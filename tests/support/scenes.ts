import { AVAILABLE_SHADERS } from "../../dist/index.js";
import type {
  LayerRequest,
  Moment,
  SceneRequest,
  ShaderRequest,
} from "./browser.ts";
import {
  paintColours,
  paintDisc,
  paintFineTexture,
  paintFlatPicture,
  paintMaskPicture,
  paintPlaces,
  paintQuarters,
  paintRectangle,
  paintShapes,
  paintSlope,
  paintTestPicture,
  paintTwoColours,
  SLOPES,
} from "./picture.ts";

const asAddress = (png: Buffer) =>
  "data:image/png;base64," + png.toString("base64");

const TEST_PICTURE = asAddress(paintTestPicture());
const MASK_PICTURE = asAddress(paintMaskPicture());
const FLAT_PICTURE = asAddress(paintFlatPicture());
const HALF_TRANSPARENT_PICTURE = asAddress(paintFlatPicture(128));
const COLOURS = asAddress(paintColours());
const QUARTERS = asAddress(paintQuarters());
const NARROW_QUARTERS = asAddress(paintQuarters(100));
const HALF_TRANSPARENT_COLOURS = asAddress(paintColours(128));
const FLAT_GREY = asAddress(paintTwoColours([128, 128, 128], [128, 128, 128]));
const RECTANGLE = asAddress(paintRectangle());
const SHAPES = asAddress(paintShapes());
/** Hues just below and just above 0. */
const LIGHT_AND_DARK = asAddress(paintTwoColours([240, 240, 240], [40, 40, 40]));
const TWO_REDS = asAddress(paintTwoColours([230, 20, 50], [230, 50, 20]));
const RED_AND_CYAN = asAddress(paintTwoColours([255, 0, 0], [0, 255, 255]));
const RED_AND_BLUE = asAddress(paintTwoColours([255, 0, 0], [0, 0, 255]));
const BLUE_AND_RED = asAddress(paintTwoColours([0, 0, 255], [255, 0, 0]));
/** They stay within what can be shown when their colours move. */
const DULL_COLOURS = asAddress(paintTwoColours([150, 110, 110], [100, 115, 150]));
/** The same brightness, as television counted it. */
const RED_ON_GREEN = asAddress(paintTwoColours([230, 0, 0], [0, 117, 0]));
const WHITE_PICTURE = asAddress(paintTwoColours([255, 255, 255], [255, 255, 255]));
const DISC = asAddress(paintDisc());
const PIXELS_IN_TURN = asAddress(paintFineTexture(false));
const PLACES = asAddress(paintPlaces());
const SINGLE_PIXELS = asAddress(paintFineTexture(true));
const GREY_AND_BLUE = asAddress(paintTwoColours([128, 128, 128], [0, 0, 255]));
const SMALL_GIF =
  "data:image/gif;base64,R0lGODlhAgACAIAAAAAAAP8AACwAAAAAAgACAAACAwQABQA7";

/** The same picture at an address of its own, so that no other scene has loaded it already. */
const another = (picture: string, name: string) => `${picture}#${name}`;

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
  dual_recolour: { toColor1: "#5b0fff", toColor2: "#ffd60f" },
};

/** For what does nothing at the start of a scene: a time in seconds when it does. */
const TIMES: Record<string, number> = { strobe: 0.3 };

const OFF = { redDryWet: 0, greenDryWet: 0, blueDryWet: 0, alphaDryWet: 0 };

const HALF_ON = {
  redDryWet: 0.5,
  greenDryWet: 0.5,
  blueDryWet: 0.5,
  alphaDryWet: 0.5,
};
const ALL_OF_ALPHA = { redDryWet: 0, greenDryWet: 0.4, blueDryWet: 1 };

/** These read another layer. */
export const READ_ANOTHER_LAYER = ["mask_from", "mask_to", "rgblend"];

/** The scene for one shader. Those that read another layer get a second one, which isn't visible itself. */
const sceneOf = (
  type: string,
  fields: object = {},
  picture = TEST_PICTURE,
): SceneRequest => {
  const shader: ShaderRequest = { type, ...FIXED[type], ...fields };
  const layers: LayerRequest[] =
    type === "mask_to"
      ? [{ picture: MASK_PICTURE }, { picture, visible: false }]
      : type === "mask_from"
        ? [{ picture }, { picture: MASK_PICTURE, visible: false }]
        : type === "rgblend"
          ? [{ picture }, { picture: COLOURS, visible: false }]
          : [{ picture }];
  if (READ_ANOTHER_LAYER.includes(type)) {
    shader.layer = 1;
  }
  return { layers, shaders: [shader], time: TIMES[type] };
};

const hsbBlur = (
  picture: string,
  radius: number,
  layer: Partial<LayerRequest> = {},
  fields: object = {},
): SceneRequest => ({
  layers: [
    {
      picture,
      ...layer,
      shaders: [
        {
          type: "hsb_blur",
          hueRadius: radius,
          saturationRadius: radius,
          lightnessRadius: radius,
          ...fields,
        },
      ],
    },
  ],
});

const onLayer = ({ layers, shaders, ...rest }: SceneRequest): SceneRequest => ({
  ...rest,
  layers: layers.map((layer, i) => (i === 0 ? { ...layer, shaders } : layer)),
});

/** The shaders of the only layer on the whole scene instead. */
const onScene = ({ layers }: SceneRequest): SceneRequest => {
  const [{ shaders, ...layer }] = layers as [LayerRequest];
  return { layers: [layer], shaders };
};

/** The thickness and softness of strokes that are compared with what is worked out by hand. */
export const AROUND_SHAPES: [thickness: number, softness: number][] = [
  [1, 0],
  [2.5, 0],
  [4, 0],
  [12, 0],
  [40, 0],
  [150, 0],
  [40, 0.5],
  [40, 1],
];
const outerStroke = (fields: object): SceneRequest => ({
  layers: [{ picture: SHAPES, shaders: [{ type: "outer_stroke", ...fields }] }],
});

const perShader = (scene: (type: string) => SceneRequest, name: string) =>
  Object.fromEntries(
    AVAILABLE_SHADERS.map((type) => [`${type} ${name}`, scene(type)]),
  );

/** A small layer that turns and grows on its way, for 25 steps. */
function onWay(type: string, fields: object = {}): SceneRequest {
  const way = (time: number): Moment => ({
    time,
    layers: [
      {
        panX: 0.2 + 0.024 * time,
        panY: 0.3 + 0.0006 * time * time,
        scale: 0.3 + 0.006 * time,
        rotation: 0.02 * time,
      },
    ],
  });
  return {
    layers: [
      {
        picture: TEST_PICTURE,
        ...way(0).layers![0],
        shaders: [{ type, ...fields }],
      },
    ],
    moments: Array.from({ length: 26 }, (_, time) => way(time)),
  };
}

const RED_AND_BLUE_SWAPPED = {
  fromColor1: "#ff0000",
  toColor1: "#0000ff",
  fromColor2: "#0000ff",
  toColor2: "#ff0000",
};

/** The place in the scene where each quarter of a picture has its middle, unless that is outside. */
type Quarters = Partial<Record<"red" | "green" | "blue" | "yellow", [x: number, y: number]>>;

const CORNER = { scale: 0.4, anchorX: 0, anchorY: 0 };
/** So small that it stays in the scene. */
const TURNED = { ...CORNER, scale: 0.3 };
/** What is in the middle of the scene is the middle of the picture, unless a layer says otherwise. It is 300 x 200 as well. */
export const ANCHORS: Record<string, [fields: Partial<LayerRequest>, Quarters]> = {
  "the middle": [
    { scale: 0.5 },
    { red: [112.5, 75], green: [187.5, 75], blue: [112.5, 125], yellow: [187.5, 125] },
  ],
  "the upper left corner": [
    { ...CORNER, panX: 0, panY: 0 },
    { red: [30, 20], green: [90, 20], blue: [30, 60], yellow: [90, 60] },
  ],
  "the lower right corner": [
    { scale: 0.4, anchorX: 1, anchorY: 1, panX: 1, panY: 1 },
    { red: [210, 140], green: [270, 140], blue: [210, 180], yellow: [270, 180] },
  ],
  "the middle of the bottom, small": [
    { scale: 0.4, anchorX: 0.5, anchorY: 1, panX: 0.5, panY: 1 },
    { red: [120, 140], green: [180, 140], blue: [120, 180], yellow: [180, 180] },
  ],
  "the middle of the bottom, large": [
    { scale: 0.8, anchorX: 0.5, anchorY: 1, panX: 0.5, panY: 1 },
    { red: [90, 80], green: [210, 80], blue: [90, 160], yellow: [210, 160] },
  ],
  "a point outside the picture": [
    { ...CORNER, anchorX: -0.5, panX: 0.1, panY: 0 },
    { red: [120, 20], green: [180, 20], blue: [120, 60], yellow: [180, 60] },
  ],
  "a corner, turned": [
    { ...TURNED, angle: 90 },
    { red: [135, 122], green: [135, 167], blue: [105, 122], yellow: [105, 167] },
  ],
  "a corner, turned more than once around": [
    { ...TURNED, angle: 450 },
    { red: [135, 122], green: [135, 167], blue: [105, 122], yellow: [105, 167] },
  ],
  "a corner, turned the other way": [
    { ...TURNED, angle: -90 },
    { red: [165, 77], green: [165, 32], blue: [195, 77], yellow: [195, 32] },
  ],
  "a corner, turned in degrees and in radians": [
    { ...TURNED, angle: 60, rotation: Math.PI / 6 },
    { red: [135, 122], green: [135, 167], blue: [105, 122], yellow: [105, 167] },
  ],
  "a corner, flipped to the left": [
    { ...CORNER, hFlip: true },
    { red: [120, 120], green: [60, 120], blue: [120, 160], yellow: [60, 160] },
  ],
  "a corner, flipped upwards": [
    { ...CORNER, vFlip: true },
    { red: [180, 80], green: [240, 80], blue: [180, 40], yellow: [240, 40] },
  ],
  "a corner, flipped to the left and turned": [
    { ...TURNED, hFlip: true, angle: 90 },
    { red: [135, 77], green: [135, 32], blue: [105, 77], yellow: [105, 32] },
  ],
  "the top, filling the scene": [
    { picture: NARROW_QUARTERS, fillCanvas: true, anchorY: 0, panY: 0 },
    { red: [75, 150], green: [225, 150] },
  ],
  "the bottom, filling the scene": [
    { picture: NARROW_QUARTERS, fillCanvas: true, anchorY: 1, panY: 1 },
    { blue: [75, 50], yellow: [225, 50] },
  ],
  "a corner, without a size": [{ ...CORNER, scale: 0 }, {}],
};

/** The layer stays where it is, but by another anchor, and turned in degrees. Its picture is 300 x 200. */
const byAnotherAnchor = (
  { scale = 1, panX = 0.5, panY = 0.5, rotation = 0, hFlip, ...rest }: any,
  anchorX = 0,
  anchorY = 1,
): Partial<LayerRequest> => {
  const x = (anchorX - 0.5) * 300 * scale * (hFlip ? -1 : 1);
  const y = (anchorY - 0.5) * 200 * scale;
  const [cos, sin] = [Math.cos(rotation), Math.sin(rotation)];
  return {
    ...rest,
    scale,
    hFlip,
    anchorX,
    anchorY,
    panX: panX + (x * cos - y * sin) / 300,
    panY: panY + (x * sin + y * cos) / 200,
    angle: (rotation * 180) / Math.PI,
  };
};

const withOtherAnchors = ({ layers, moments, ...rest }: SceneRequest): SceneRequest => ({
  ...rest,
  layers: layers.map((layer) => byAnotherAnchor(layer) as LayerRequest),
  moments: moments?.map(({ layers, ...moment }) => ({
    ...moment,
    layers: layers?.map((layer) => byAnotherAnchor(layer)),
  })),
});

/** A VHS without any of its parts. */
const NEW_TAPE = { colourBleed: 0, wobble: 0, trackingSize: 0, noise: 0, softness: 0 };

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
  "anaglyph-negative": sceneOf("anaglyph", { pixelSize: -10 }),
  "anaglyph-transparent": {
    layers: [
      { picture: FLAT_PICTURE, scale: 0.75, panX: 0.4 },
      {
        picture: HALF_TRANSPARENT_COLOURS,
        scale: 0.6,
        shaders: [{ type: "anaglyph", pixelSize: 15 }],
      },
    ],
  },
  "layer-anchor": {
    layers: [
      {
        picture: TEST_PICTURE,
        scale: 0.6,
        panX: 0.2,
        panY: 0.8,
        anchorX: 1,
        anchorY: 1,
        angle: -20,
        hFlip: true,
      },
    ],
  },
  "adjustment-strong": sceneOf("adjustment", {
    gamma: 1.5,
    contrast: 1.4,
    saturation: 0.5,
    brightness: 0.9,
    red: 1.2,
    blue: 0.6,
  }),
  "bichromatic_split-steps": sceneOf("bichromatic_split", { steps: 4 }),
  "bichromatic_split-flat": sceneOf("bichromatic_split", { flatColors: true }),
  "light_split-inverse": sceneOf("light_split", { inverse: true }),
  "halftone-cmyk": sceneOf("halftone", { mode: "cmyk" }),
  "halftone-transparent": sceneOf("halftone", {
    size: 12,
    angle: -25,
    softness: 0.4,
    color: "#ff0fc3",
    transparent: true,
  }),
  "rainbow_halo-stars": sceneOf("rainbow_halo", {
    radius: 60,
    turns: 3,
    shift: 0.4,
    arms: 5,
    twist: 90,
    glow: 1,
  }),
  "rainbow_halo-twist": sceneOf("rainbow_halo", { twist: 180 }),
  "moire-transparent": sceneOf("moire", {
    detail: 0.35,
    shift: 0.3,
    size: 3,
    strength: 0.6,
    softness: 0.7,
    panX: 0.2,
    panY: 0.4,
    mode: "transparent",
  }),
  "moire-displace": sceneOf("moire", { strength: 0.5, mode: "displace" }),
  "antialias-posterize": {
    layers: [{ picture: TEST_PICTURE }],
    shaders: [{ type: "posterize" }, { type: "antialias" }],
  },
  "kaleidoscope-moved": sceneOf("kaleidoscope", {
    segments: 5,
    angle: 200,
    zoom: 0.7,
    panX: 0.3,
    panY: 0.6,
  }),
  "drop_shadow-colour": sceneOf("drop_shadow", {
    angle: 200,
    distance: 15,
    softness: 0,
    strength: 1,
    color: "#ff0fc3",
  }),
  "onion_skin-moved": onWay("onion_skin"),
  "onion_skin-front": onWay("onion_skin", {
    copies: 3,
    spacing: 8,
    opacity: 0.8,
    falloff: 0.5,
    tint: "#0fff8b",
    tintStrength: 0.7,
    front: true,
  }),
  "movement_extraction-moved": onWay("movement_extraction"),
  "movement_extraction-difference": onWay("movement_extraction", {
    delay: 8,
    show: "difference",
    rest: "colour",
  }),
  "datamosh-moved": onWay("datamosh", { blockSize: 8 }),
  "datamosh-guided": {
    layers: [{ picture: TEST_PICTURE }, { picture: COLOURS, visible: false }],
    shaders: [{ type: "datamosh", layer: 1, healing: 0.02, strength: 1.5 }],
    moments: Array.from({ length: 16 }, (_, i) => ({
      time: i,
      layers: [{}, { rotation: 0, angle: 3 * i }],
    })),
  },
  "rgblend-transparent": {
    layers: [
      { picture: COLOURS },
      { picture: TEST_PICTURE, visible: false, scale: 0.8, rotation: 0.3 },
    ],
    shaders: [
      {
        type: "rgblend",
        layer: 1,
        redMode: "normal",
        greenMode: "overlay",
        blueMode: "subtract",
      },
    ],
  },
  "dual_recolour-soft": sceneOf(
    "dual_recolour",
    { ...RED_AND_BLUE_SWAPPED, threshold1: 0.4, threshold2: 0.4, softness: 0.4 },
    COLOURS,
  ),
  "edges-soft": sceneOf("edges", { soft: true, thickness: 8, pictureColors: true }),
  "edges-thick": sceneOf("edges", { thickness: 12, color: "#0fff8b", background: "picture" }),
  "edges-smooth": sceneOf("edges", {
    smoothing: 12,
    pictureColors: true,
    background: "colour",
    backgroundColor: "#0f0f4b",
  }),
  "strobe-colour": sceneOf("strobe", { color: "#ff0fc3", redDryWet: 0.7 }),
  "strobe-negative": sceneOf("strobe", { mode: "negative" }),
  "strobe-transparent": sceneOf("strobe", {
    mode: "transparent",
    alphaDryWet: 0.5,
    redDryWet: 0.5,
    greenDryWet: 0.5,
    blueDryWet: 0.5,
  }),
  "blur-large": {
    layers: [{ picture: TEST_PICTURE, scale: 0.5 }],
    shaders: [{ type: "blur", radius: 40 }],
  },
  "palette_recolour-greys": sceneOf("palette_recolour", {
    color1: "#ff0f4b",
    color2: "#0f9fff",
    color3: "#101010",
    color4: "#808080",
    color5: "#ffffff",
    onlyHue: false,
  }),
  "blur-shape": sceneOf("blur", { radius: 20, ignoreAlpha: true }),
  "hsb_blur-large": hsbBlur(TEST_PICTURE, 40, { scale: 0.5 }),
  "hsb_blur-shape": sceneOf("hsb_blur", {
    hueRadius: 40,
    saturationRadius: 20,
    lightnessRadius: 10,
    ignoreAlpha: true,
  }),
  "hsb_blur-colour": sceneOf("hsb_blur", { hueRadius: 20, saturationRadius: 20, lightnessRadius: 0 }),
  "outer_stroke-thick": outerStroke({ thickness: 14, color: "#0fd6ff" }),
  "outer_stroke-soft": outerStroke({ thickness: 24, softness: 0.7, color: "#ff0fc3" }),
  "vhs-worn": {
    layers: [
      {
        picture: TEST_PICTURE,
        scale: 0.7,
        shaders: [
          { type: "vhs", colourBleed: 1.5, wobble: 1.5, noise: 1, softness: 1, trackingSize: 0.5 },
        ],
      },
    ],
    time: 0.7,
  },
  "xerox-dragged": {
    layers: [
      {
        picture: TEST_PICTURE,
        scale: 0.8,
        shaders: [
          { type: "xerox", generations: 8.5, drag: 1, toner: 0.6, dirt: 1, paperColor: "#ffe9c0", inkColor: "#3a0a5e", newDirt: 6 },
        ],
      },
    ],
    time: 0.7,
  },
  "xerox-transparent": sceneOf("xerox", { generations: 2, exposure: 0.35, transparentPaper: true, inkColor: "#ff0fc3" }),
  "vhs-bleed": sceneOf("vhs", { ...NEW_TAPE, colourBleed: 3 }),
  "outer_glow-full": sceneOf("outer_glow", {
    size: 8,
    strength: 3,
    color: "#0fd6ff",
  }),
  "drip-dark": sceneOf("drip", { meltDark: true, threshold: 0.3, length: 60, columnWidth: 8 }),
  "drip-threads": sceneOf("drip", { columnWidth: 1, length: 60 }),
  "engraving-banknote": sceneOf("engraving", {
    spacing: 5,
    angle: 15,
    curve: 2.5,
    crossThreshold: 0.35,
    color: "#1c4b34",
    paperColor: "#e8e4c9",
  }),
  "engraving-transparent": sceneOf("engraving", { pictureColors: true, transparent: true }),
  "feedback-moved": onWay("feedback"),
  "feedback-away": {
    ...sceneOf("feedback", { zoom: 0.9, turn: 8, hueShift: 15, front: true }),
    moments: Array.from({ length: 26 }, (_, time) => ({ time })),
  },
  "time_slice-moved": onWay("time_slice"),
  "time_slice-slanted": onWay("time_slice", { length: 18, angle: 30, sliceSize: 12 }),
  "time_slice-squares": onWay("time_slice", { delayBy: "brightness", sliceSize: 14 }),
  "drip-slanted": {
    layers: [
      {
        picture: TEST_PICTURE,
        scale: 0.6,
        panX: 0.4,
        shaders: [{ type: "drip", angle: 30, length: 100, columnWidth: 20, unevenness: 0.5 }],
      },
    ],
  },
};

/** Settings that make a shader treat colours in another way than its default values do. */
export const OTHER_VALUES: Record<string, [type: string, fields: object]> = {
  "hnoise, negative": [
    "hnoise",
    { noiseSize: 20, lineThickness: 4, strength: 0.5, negative: true },
  ],
  "adjustment, too bright": ["adjustment", { brightness: 3, contrast: 3 }],
  "adjustment, too bright and half transparent": [
    "adjustment",
    { brightness: 3, alpha: 0.5 },
  ],
  "bichromatic_split, in steps": [
    "bichromatic_split",
    { ...FIXED.bichromatic_split, steps: 4 },
  ],
  "bichromatic_split, in two colours": [
    "bichromatic_split",
    { ...FIXED.bichromatic_split, flatColors: true },
  ],
  "light_split, on": ["light_split", { darken: true, lighten: true }],
  "light_split, inverse": [
    "light_split",
    { darken: true, lighten: true, inverse: true },
  ],
  "palette_recolour, all of the colour": [
    "palette_recolour",
    { onlyHue: true, onlySaturation: true, onlyLightness: true },
  ],
  "recolour, the hue of all but black": [
    "recolour",
    { toColor: "#3f0fc3", not: true, onlyHue: true },
  ],
  "dual_recolour, soft": [
    "dual_recolour",
    { ...RED_AND_BLUE_SWAPPED, threshold1: 0.5, threshold2: 0.6, softness: 0.5 },
  ],
  "dual_recolour, soft and only the hue": [
    "dual_recolour",
    { ...RED_AND_BLUE_SWAPPED, softness: 0.3, onlyHue: true },
  ],
  "chroma, pink": ["chroma", { color: "#c83c78", threshold: 0.3 }],
  "crosses, as large as they are light": ["crosses", { variableCrossSize: true }],
  "luma_key, not": ["luma_key", { not: true }],
  "mask_from, inverse": ["mask_from", { inverse: true }],
  "mask_to, inverse": ["mask_to", { inverse: true }],
  "hsb_blur, mostly the lightness": [
    "hsb_blur",
    { hueRadius: 1, saturationRadius: 1, lightnessRadius: 20 },
  ],
  "rainbow_halo, as it was in hsb_blur": [
    "rainbow_halo",
    { turns: 1, arms: 64, glow: 0 },
  ],
  // With more glow or turns, the few shades of a half transparent grey get different hues.
  "rainbow_halo, few arms that twist": [
    "rainbow_halo",
    { radius: 60, turns: 1, shift: 0.4, arms: 3, twist: 90, glow: 0.3 },
  ],
  "moire, light and soft": ["moire", { color: "#ffe0f0", softness: 1 }],
  "moire, transparent and soft": [
    "moire",
    { mode: "transparent", strength: 0.5, softness: 0.5 },
  ],
  "moire, displace": ["moire", { mode: "displace" }],
  "drip, the dark parts": ["drip", { meltDark: true, length: 40 }],
  "kaleidoscope, turned": ["kaleidoscope", { segments: 3, angle: 77, zoom: 1.7 }],
  "xerox, transparent paper": ["xerox", { transparentPaper: true, inkColor: "#ff0fc3", drag: 1 }],
  "vhs, strong": ["vhs", { colourBleed: 2, wobble: 1, noise: 1, softness: 1, trackingSize: 0.5 }],
  "edges, thick, over the picture": ["edges", { thickness: 9, background: "picture" }],
  "edges, in the picture's colours, on another": [
    "edges",
    { pictureColors: true, background: "colour", backgroundColor: "#0f0f4b" },
  ],
  "edges, soft": ["edges", { soft: true, thickness: 6 }],
  "engraving, in the colours of the picture": ["engraving", { pictureColors: true }],
  "engraving, without paper": ["engraving", { transparent: true, color: "#ff0fc3" }],
  "strobe, pink": ["strobe", { color: "#ff0fc3" }],
  "strobe, negative": ["strobe", { mode: "negative" }],
  "strobe, transparent": ["strobe", { mode: "transparent" }],
  "rgblend, normal, overlay and add": [
    "rgblend",
    { redMode: "normal", greenMode: "overlay", blueMode: "add" },
  ],
  "rgblend, subtract, lighten and darken": [
    "rgblend",
    { redMode: "subtract", greenMode: "lighten", blueMode: "darken" },
  ],
  "movement_extraction, on a colour": ["movement_extraction", { rest: "colour" }],
};

/** The colours, as they are and half transparent. */
const colours = (name: string, type: string, fields: object = {}) => ({
  [`${name}, colours`]: sceneOf(type, fields, COLOURS),
  [`${name}, half transparent colours`]: sceneOf(
    type,
    fields,
    HALF_TRANSPARENT_COLOURS,
  ),
});

/** Luma Key on greys above one colour, and on both together. */
const lumaKey = (name: string, fields: object) => {
  const shaders = [{ type: "luma_key", ...fields }];
  return {
    [`luma_key on a layer above another, ${name}`]: {
      layers: [{ picture: FLAT_PICTURE }, { picture: COLOURS, shaders }],
    },
    [`luma_key on the scene, ${name}`]: {
      layers: [{ picture: FLAT_PICTURE }, { picture: COLOURS }],
      shaders,
    },
  };
};

/** Low and top threshold, and whether it is the other way round. */
export const LUMA_KEYS: Record<string, [low: number, top: number, not: boolean]> =
  {
    "a soft range": [0.3, 0.7, false],
    "a soft range, not": [0.3, 0.7, true],
    "the thresholds swapped": [0.7, 0.3, false],
    "one threshold": [0.5, 0.5, false],
    "one threshold, not": [0.5, 0.5, true],
    "all of the range": [0, 1, false],
  };

const perReader = (scene: (type: string) => SceneRequest, name: string) =>
  Object.fromEntries(
    READ_ANOTHER_LAYER.map((type) => [`${type} ${name}`, scene(type)]),
  );

/** Moved, scaled and turned, each in another way. */
const SMALL_BOTH: Partial<LayerRequest>[] = [
  { scale: 0.7, panX: 0.4, panY: 0.55, rotation: 0.3 },
  { scale: 0.6, panX: 0.55, panY: 0.45, rotation: -0.5, hFlip: true },
];

/** One that reads another layer, on a layer. The two layers have these fields. */
const masked = (
  type: string,
  fields: Partial<LayerRequest>[] = [],
): SceneRequest => ({
  layers: onLayer(sceneOf(type)).layers.map((layer, i) => ({
    ...layer,
    ...fields[i],
  })),
});

const maskedBySmaller = (type: string, fields: object): SceneRequest => {
  const [own, other] = onLayer(sceneOf(type, fields)).layers;
  return { layers: [own!, { ...other!, scale: 0.5 }] };
};

const small = (type: string, fields: object): SceneRequest => ({
  layers: [
    { picture: FLAT_PICTURE, scale: 0.5, shaders: [{ type, ...fields }] },
  ],
});

/** What these make of one colour is that same colour, also at the edges, whatever they read around a pixel. */
export const KEEP_ONE_COLOUR: Record<string, object> = {
  antialias: {},
  blur: { radius: 10, ignoreAlpha: true },
  crosses: { gridSize: 37, crossSize: 40, lineThickness: 80 },
  hnoise: { noiseSize: 40, lineThickness: 4, strength: 1 },
  hsb_blur: { hueRadius: 10, saturationRadius: 10, lightnessRadius: 10, ignoreAlpha: true },
  moire: { mode: "displace", strength: 0.5 },
  pixelate: { pixelSize: 37 },
  rainbow_halo: { radius: 60, turns: 5, shift: 0.5, arms: 7, twist: 90, glow: 1 },
  scramble: { range: 30 },
};

/** Grids and noise. Their cells fit the size of a layer at half size. */
export const GRIDS: Record<string, object> = {
  bayer_dithering: { pixelSize: 10 },
  crosses: { gridSize: 10, crossSize: 8, lineThickness: 2 },
  drip: { length: 15, columnWidth: 8, angle: 70 },
  // Lines that bend far move by what the shader rounds, which is seen at their edges.
  engraving: { spacing: 5, curve: 0.5 },
  halftone: {},
  hlines: { distance: 10, thickness: 3 },
  hnoise: { noiseSize: 20, lineThickness: 5, strength: 0.5 },
  moire: { mode: "colour" },
  montecarlo: {},
  pixelate: { pixelSize: 10 },
  primary_dithering: { pixelSize: 10 },
  scramble: {},
  vhs: { ...NEW_TAPE, noise: 1 },
  // Without a generation, only its own pixel counts.
  xerox: { generations: 0, drag: 0, toner: 1 },
  vlines: { distance: 10, thickness: 3 },
};

/** Draws no stroke, but gets room for one around what it is on. */
const ROOM: ShaderRequest = {
  type: "outer_stroke",
  thickness: 21,
  alphaThreshold: 0,
};

/** On a small layer, or on the whole scene with that layer in it: with room for a stroke, and without. */
const withRoom = (type: string): Record<string, SceneRequest> => {
  const fields = { ...KEEP_ONE_COLOUR[type], ...GRIDS[type] };
  const { layers, shaders, time } = sceneOf(type, fields);
  const small = layers.map((layer, i) =>
    i === 0 ? { ...layer, scale: 0.5 } : layer,
  );
  const both = [...shaders!, ROOM];
  return {
    [`${type}, small, on the layer`]: onLayer({
      layers: small,
      shaders,
      time,
    }),
    [`${type}, small, on the layer, then room`]: onLayer({
      layers: small,
      shaders: both,
      time,
    }),
    [`${type}, small, on the scene`]: { layers: small, shaders, time },
    [`${type}, small, on the scene, then room`]: {
      layers: small,
      shaders: both,
      time,
    },
  };
};

/** A layer that goes beyond the scene to the left and above: with room for a shadow, and without. */
const beyondTheScene = (type: string): Record<string, SceneRequest> => {
  const { layers, shaders, time } = sceneOf(type, {
    ...KEEP_ONE_COLOUR[type],
    ...GRIDS[type],
  });
  const [first, ...others] = layers;
  const large = { ...first!, panX: 0.4, panY: 0.3 };
  const on = (shaders: ShaderRequest[]): SceneRequest => ({
    layers: [{ ...large, shaders }, ...others],
    time,
  });
  return {
    [`${type}, beyond the scene`]: on(shaders!),
    [`${type}, beyond the scene, then room`]: on([...shaders!, ROOM]),
  };
};

/** On a layer whose upper left part is 40 pixels outside, and on one that is whole. */
const movedGrids = (type: string): Record<string, SceneRequest> => {
  const shaders = [{ type, ...GRIDS[type] }];
  const colours = { picture: COLOURS, scale: 0.5 };
  return {
    [`${type}, whole`]: { layers: [{ ...colours, shaders }] },
    [`${type}, after room`]: {
      layers: [{ ...colours, shaders: [ROOM, ...shaders] }],
    },
    // Half its size is 75 and 50 pixels.
    [`${type}, half outside`]: {
      layers: [{ ...colours, panX: 35 / 300, panY: 10 / 200, shaders }],
    },
    [`${type} on the scene, small layer`]: {
      layers: [{ picture: FLAT_PICTURE, scale: 0.5 }],
      shaders,
    },
    [`${type} on the scene, large layer`]: {
      layers: [{ picture: FLAT_PICTURE }],
      shaders,
    },
  };
};

/** Noise that shows how large its numbers are, and the picture it is on. */
const NOISES: Record<string, [picture: string, fields: object]> = {
  montecarlo: [FLAT_PICTURE, { strength: 0.5 }],
  scramble: [MASK_PICTURE, { range: 10 }],
  hnoise: [FLAT_PICTURE, { noiseSize: 3, lineThickness: 1, strength: 1, negative: true }],
};
/** What the noise begins with. With the lower ones it had rings in it once. */
export const SEEDS = [0, 0.0001, 0.001, 0.002, 0.005, 0.01, 0.03, 0.7];
const noises = Object.fromEntries(
  SEEDS.flatMap((seed) => [
    ...Object.entries(NOISES).map(
      ([type, [picture, fields]]): [string, SceneRequest] => [
        `${type} that begins with ${seed}`,
        { ...sceneOf(type, fields, picture), seed },
      ],
    ),
    [
      `little montecarlo that begins with ${seed}`,
      { ...sceneOf("montecarlo", {}, FLAT_PICTURE), seed },
    ],
  ]),
);

/** What draws lines, after blocks of 4 pixels. Each line is as thick as a block. */
export const LINES: Record<string, object> = {
  hlines: { distance: 8, thickness: 4 },
  vlines: { distance: 8, thickness: 4 },
  crosses: { gridSize: 16, crossSize: 12, lineThickness: 4 },
};
const BLOCKS = ["bayer_dithering", "primary_dithering", "pixelate"];
const linesOnBlocks = Object.fromEntries(
  Object.entries(LINES).flatMap(([type, fields]) =>
    BLOCKS.map((blocks): [string, SceneRequest] => [
      `${type} on ${blocks}`,
      {
        layers: [
          {
            picture: MASK_PICTURE,
            scale: 0.8,
            shaders: [
              { type: blocks, pixelSize: 4 },
              { type, ...fields },
            ],
          },
        ],
      },
    ]),
  ),
);

/** A stroke of 12 pixels around what is from `left` to `right` and from `top` to `bottom`. */
const stroke = (picture: string, layer: object): SceneRequest => ({
  layers: [{ picture, ...layer }],
  shaders: [{ type: "outer_stroke", thickness: 12 }],
});
type Sides = { left: number; top: number; right: number; bottom: number };
export const STROKES: Record<string, [SceneRequest, Sides]> = Object.fromEntries(
  (
    [
      [
        "a small layer",
        stroke(RECTANGLE, { scale: 0.6 }),
        { left: 120, top: 76, right: 180, bottom: 124 },
      ],
      [
        "a smaller layer",
        stroke(RECTANGLE, { scale: 0.3 }),
        { left: 135, top: 88, right: 165, bottom: 112 },
      ],
      [
        "a layer as large as the scene",
        stroke(RECTANGLE, {}),
        { left: 100, top: 60, right: 200, bottom: 140 },
      ],
      [
        "a picture that reaches its own edges",
        stroke(FLAT_PICTURE, { scale: 0.5 }),
        { left: 75, top: 50, right: 225, bottom: 150 },
      ],
    ] as [string, SceneRequest, Sides][]
  ).flatMap(([name, scene, sides]) => [
    [`${name}, on the layer`, [onLayer(scene), sides]],
    [`${name}, on the scene`, [scene, sides]],
  ]),
);

const halftone = (
  picture: string,
  layer: Partial<LayerRequest> = {},
  fields: object = {},
): SceneRequest => ({
  layers: [{ picture, ...layer, shaders: [{ type: "halftone", ...fields }] }],
});

export const HALO_ARMS = [5, 32, 64];
export const HALO_TWISTS = [0, 0.01, 30, 90, -90, 180];

const rainbowHalo = (picture: string, fields: object): SceneRequest => ({
  layers: [{ picture, shaders: [{ type: "rainbow_halo", ...fields }] }],
});

/** Its rings are black, on one colour. */
const moire = (fields: object, seed?: number): SceneRequest => ({
  ...sceneOf("moire", fields, FLAT_PICTURE),
  seed,
});

const SHADOW = { type: "drop_shadow", softness: 0, strength: 1 };

/** With hard edges, and as black as can be. */
const dropShadow = (
  picture: string,
  layer: object,
  fields: object,
  before: ShaderRequest[] = [],
): SceneRequest => ({
  layers: [{ picture, ...layer, shaders: [...before, { ...SHADOW, ...fields }] }],
});

/** With a picture as large as the scene, unless `layer` says otherwise. */
const anaglyph = (
  picture: string,
  layer: object = {},
  pixelSize = 20,
  before: ShaderRequest[] = [],
  after: ShaderRequest[] = [],
): SceneRequest => ({
  layers: [
    { picture, ...layer, shaders: [...before, { type: "anaglyph", pixelSize }, ...after] },
  ],
});

/** How far the shadow of these falls to the right and down. */
export const SHADOW_PLACES: Record<string, [x: number, y: number, fields: object]> =
  {
    right: [20, 0, { angle: 0, distance: 20 }],
    down: [0, 20, { angle: 90, distance: 20 }],
    left: [-20, 0, { angle: 180, distance: 20 }],
    up: [0, -20, { angle: 270, distance: 20 }],
    "to the lower right": [20, 20, { distance: 20 * Math.SQRT2 }],
    "to the other side, with a distance below 0": [-20, 0, { angle: 0, distance: -20 }],
    "right below it": [0, 0, { distance: 0 }],
  };

/** Further away than half of the small layer that has it. */
const FAR_SHADOW = { distance: 60 * Math.SQRT2 };
const SMALL_FLAT: LayerRequest = { picture: FLAT_PICTURE, scale: 0.5 };

/** Two copies that are 10 steps apart, and equally strong. */
const ONION = {
  type: "onion_skin",
  copies: 2,
  spacing: 10,
  opacity: 0.5,
  falloff: 0,
};
/** 60 pixels wide and 40 high. Its middle is this far from the left and from above. */
const smallAt = (x: number, y = 100, scale = 0.2) => ({
  scale,
  panX: x / 300,
  panY: y / 200,
});
/** It is there at the steps 0, 10 and 20, and what is seen is step 25. */
const ONION_WAY = [40, 110, 180, 250];
const onionMoments = (places = ONION_WAY.map((x) => smallAt(x))): Moment[] =>
  places.map((layer, i) => ({ time: [0, 10, 20, 25][i]!, layers: [layer] }));

const onionSkin = (
  shaders: ShaderRequest[],
  scene: Partial<SceneRequest> = {},
): SceneRequest => ({
  layers: [{ picture: FLAT_PICTURE, ...smallAt(40), shaders }],
  moments: onionMoments(),
  ...scene,
});

/** The first shader, on the first layer or on the scene. */
const setFirst = (place: "onLayers" | "shaders", fields: object): Partial<Moment> =>
  place === "onLayers" ? { onLayers: [[fields]] } : { shaders: [fields] };

const hideAndShow = (
  time: number,
  place: "onLayers" | "shaders",
  undrawn = false,
): Moment[] => [
  { time, undrawn, ...setFirst(place, { visible: false }) },
  { time: undrawn ? time : time + 1, ...setFirst(place, { visible: true }) },
];

const WITHOUT_ONION: Record<string, SceneRequest> = {
  "onion_skin, time jumps back": onionSkin([ONION], {
    moments: [...onionMoments(), { time: 3, layers: [smallAt(250)] }],
  }),
  "onion_skin, hidden and shown again": onionSkin([ONION], {
    moments: [
      ...onionMoments(),
      { time: 25, layers: [{ visible: false }] },
      { time: 26, layers: [{ visible: true }] },
    ],
  }),
  "onion_skin, in an export that just began": onionSkin([ONION], {
    moments: [...onionMoments(), { time: 26, apart: "begins" }],
  }),
  "onion_skin, the shader hidden and shown again on a layer": onionSkin([ONION], {
    moments: [...onionMoments(), ...hideAndShow(25, "onLayers")],
  }),
  "onion_skin, the shader hidden and shown again on the scene": {
    ...onionSkin([]),
    shaders: [ONION],
    moments: [...onionMoments(), ...hideAndShow(25, "shaders")],
  },
  "onion_skin, the shader hidden and shown again before anything is drawn": onionSkin(
    [ONION],
    { moments: [...onionMoments(), ...hideAndShow(25, "onLayers", true)] },
  ),
};

/** All of these look the same. */
export const SAME_ONIONS: Record<string, SceneRequest> = {
  "on the scene": {
    layers: [{ picture: FLAT_PICTURE, ...smallAt(40) }],
    shaders: [ONION],
    moments: onionMoments(),
  },
  "under a shader on the scene": onionSkin([ONION], {
    shaders: [{ type: "adjustment" }],
  }),
  "before a shader": onionSkin([ONION, { type: "adjustment" }]),
  "after a shader": onionSkin([{ type: "adjustment" }, ONION]),
  "before one that needs room": onionSkin([ONION, ROOM]),
  "after one that needs room": onionSkin([ROOM, ONION]),
  "beside one that never has a copy": onionSkin([
    { ...ONION, spacing: 1000, opacity: 0 },
    ONION,
  ]),
  "drawn many times": onionSkin([ONION], {
    moments: [0, 0.4, 5, 10, 10.6, 15, 20, 20.9, 23, 25, 25.5].map((time) => ({
      time,
      layers: [
        smallAt(ONION_WAY[[10, 20, 23].filter((from) => time >= from).length]!),
      ],
    })),
  }),
  "at dry/wet 0 until it is seen": onionSkin([{ ...ONION, ...OFF }], {
    moments: [
      ...onionMoments().slice(0, -1),
      {
        ...onionMoments().at(-1)!,
        onLayers: [[{ redDryWet: 1, greenDryWet: 1, blueDryWet: 1, alphaDryWet: 1 }]],
      },
    ],
  }),
  "edited while time stands still": onionSkin([ONION], {
    moments: [
      { time: 0, layers: [smallAt(200)] },
      { time: 10, layers: [smallAt(200)] },
      { time: 10, layers: [smallAt(110)] },
      { time: 20, layers: [smallAt(40)] },
      { time: 20, layers: [smallAt(180)] },
      { time: 25, layers: [smallAt(200)] },
      { time: 25, layers: [smallAt(250)] },
    ],
  }),
  "after an export": onionSkin([ONION], {
    moments: [
      ...onionMoments(),
      { time: 0, layers: [smallAt(150)], apart: "begins" },
      { time: 10, layers: [smallAt(200)] },
      { time: 25, layers: [smallAt(250)], apart: "ends" },
    ],
  }),
  // The one from step 30 is still seen. Those that were due at 10 and 20 are gone.
  "after steps that weren't drawn": onionSkin([ONION], {
    moments: [
      { time: 0, layers: [smallAt(200)] },
      { time: 9, layers: [smallAt(200)] },
      { time: 33, layers: [smallAt(110)] },
      { time: 42, layers: [smallAt(180)] },
      { time: 49, layers: [smallAt(250)] },
    ],
  }),
};

/** Its last result goes 10 pixels to the right in each step, and only 0.9 of it stays. */
const SHIFT = { type: "feedback", zoom: 1, turn: 0, shiftX: 10, amount: 0.9 };
const each = (from: number, to: number, moment: Partial<Moment> = {}): Moment[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ ...moment, time: from + i }));
const feedback = (
  shaders: ShaderRequest[] = [SHIFT],
  scene: Partial<SceneRequest> = {},
  x = 50,
): SceneRequest => ({
  layers: [{ picture: FLAT_PICTURE, ...smallAt(x), shaders }],
  moments: each(0, 5),
  ...scene,
});

const onSceneToo = (scene: SceneRequest): SceneRequest => ({ ...scene, ...onScene(scene) });

/** All of these look the same. */
export const SAME_FEEDBACKS: Record<string, SceneRequest> = {
  "on the scene": onSceneToo(feedback()),
  "drawn a second time": feedback(),
  "under a shader on the scene": feedback([SHIFT], { shaders: [{ type: "adjustment" }] }),
  "after a shader that needs room": feedback([ROOM, SHIFT]),
  "before a shader that needs room": feedback([SHIFT, ROOM]),
  "in floats": feedback([SHIFT], { floats: true }),
  "drawn many times": feedback([SHIFT], {
    moments: each(0, 5).flatMap((moment) => [moment, { time: moment.time + 0.4 }, { time: moment.time + 0.8 }]),
  }),
  "with steps that weren't drawn": feedback([SHIFT], { moments: [{ time: 0 }, { time: 2 }, { time: 5 }] }),
  "with only the last step drawn": feedback([SHIFT], { moments: [{ time: 0 }, { time: 5 }] }),
  "edited while time stands still": feedback([SHIFT], {
    moments: each(0, 5).flatMap((moment) => [
      { ...moment, layers: [smallAt(200)] },
      { ...moment, layers: [smallAt(50)] },
    ]),
  }),
  "in an export": feedback([SHIFT], {
    moments: [...each(7, 12), { time: 0, apart: "begins" }, ...each(1, 5)],
  }),
  "after an export": feedback([SHIFT], {
    moments: [
      ...each(0, 3),
      { time: 0, apart: "begins", layers: [smallAt(200)] },
      { time: 1 },
      { time: 4, apart: "ends", layers: [smallAt(50)] },
      { time: 5 },
    ],
  }),
  "after time jumps back": feedback([SHIFT], { moments: [...each(4, 9), ...each(0, 5)] }),
};

/** In these only the layer itself is seen. */
export const NO_FEEDBACKS: Record<string, SceneRequest> = {
  "time jumps back": feedback([SHIFT], { moments: [...each(3, 9), { time: 1 }] }),
  "time jumps far ahead": feedback([SHIFT], { moments: [...each(0, 5), { time: 60 }] }),
  "in an export that just began": feedback([SHIFT], {
    moments: [...each(0, 5), { time: 6, apart: "begins" }],
  }),
  "the shader hidden and shown again on a layer": feedback([SHIFT], {
    moments: [...each(0, 5), ...hideAndShow(6, "onLayers")],
  }),
  "the shader hidden and shown again on the scene": onSceneToo(
    feedback([SHIFT], { moments: [...each(0, 5), ...hideAndShow(6, "shaders")] }),
  ),
  "a signal refreshes it": feedback(
    // It is 1 at the end.
    [{ ...SHIFT, signaledFields: { refresh: "scene.elapsedTime" } }],
    { moments: each(25, 30) },
  ),
  "without an amount": feedback([{ ...SHIFT, amount: 0 }]),
  "with an amount below 0": feedback([{ ...SHIFT, amount: -1 }]),
};

/** With settings that are 0, or that nobody can choose but a signal can give. */
export const ODD_FEEDBACKS: Record<string, object> = {
  "a zoom of 0": { zoom: 0 },
  "a zoom below 0": { zoom: -2 },
  "a large zoom": { zoom: 1e6 },
  "an amount of 5": { amount: 5, front: true },
  "large angles": { turn: 1e5, hueShift: -1e5 },
  "all of it no number": { zoom: NaN, turn: NaN, shiftX: NaN, hueShift: NaN, panX: NaN, amount: NaN },
};

/** Up to step 200. The steps in between are made up for, in less time. */
const LONG: Moment[] = Array.from({ length: 10 }, (_, i) => ({ time: 20 * (i + 1) }));
/** The layer is seen for five steps and then never again, and the largest amount fades for 200 steps. */
const fading = (fields: object, floats: boolean): SceneRequest => ({
  layers: [{ picture: TEST_PICTURE, scale: 0.6 }],
  shaders: [{ type: "feedback", amount: 1, ...fields }],
  floats,
  moments: [...each(0, 5), { time: 6, layers: [{ visible: false }] }, ...LONG],
});
export const FADINGS: Record<string, object> = {
  "that stands still": { zoom: 1, turn: 0 },
  "that turns, with a hue shift": { zoom: 0.99, turn: 3, hueShift: 7 },
  "in front": { zoom: 1, turn: 1, front: true },
};

/** For 200 steps at the largest amount. No copy is seen for longer, so it looks the same after a minute. */
export const LONG_FEEDBACKS: Record<string, object> = {
  "towards you": {},
  "away from you": { zoom: 0.96 },
  "towards you, in front": { front: true },
  "away from you, in front": { zoom: 0.96, front: true },
};

const feedbacks: Record<string, SceneRequest> = {
  "a small layer on the left": { layers: [{ picture: FLAT_PICTURE, ...smallAt(50) }] },
  "feedback to the right": feedback(),
  ...Object.fromEntries(
    Object.entries(SAME_FEEDBACKS).map(([name, scene]) => [`feedback ${name}`, scene]),
  ),
  ...Object.fromEntries(
    Object.entries(NO_FEEDBACKS).map(([name, scene]) => [`feedback, ${name}`, scene]),
  ),
  ...Object.fromEntries(
    Object.entries(ODD_FEEDBACKS).map(([name, fields]) => [
      `feedback with ${name}`,
      { ...sceneOf("feedback", fields), moments: each(0, 5) },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(FADINGS).flatMap(([name, fields]) =>
      [false, true].map((floats) => [
        `feedback ${name}, long gone${floats ? ", in floats" : ""}`,
        fading(fields, floats),
      ]),
    ),
  ),
  ...Object.fromEntries(
    Object.entries(LONG_FEEDBACKS).map(([name, fields]) => [
      `feedback ${name}, for long`,
      { ...sceneOf("feedback", { amount: 1, ...fields }, COLOURS), moments: [{ time: 0 }, ...LONG] },
    ]),
  ),
  "feedback of a layer that moves": feedback([{ ...SHIFT, shiftX: 0 }], {
    moments: [40, 110, 180, 250].map((x, time) => ({ time, layers: [smallAt(x)] })),
  }),
  "feedback of a layer that is gone": feedback([{ ...SHIFT, shiftX: 0 }], {
    moments: [{ time: 0 }, { time: 1, layers: [smallAt(400)] }, { time: 2 }],
  }),
  "feedback, a turn on the scene": onSceneToo(
    feedback([{ ...SHIFT, shiftX: 0, turn: 90 }], { moments: each(0, 1) }, 210),
  ),
  "feedback, a turn on the layer": feedback(
    [{ ...SHIFT, shiftX: 0, turn: 90 }],
    { moments: each(0, 1) },
    210,
  ),
  "feedback, a turn around its corner": feedback(
    [{ ...SHIFT, shiftX: 0, turn: 90, panX: 0, panY: 1 }],
    { moments: each(0, 1) },
    210,
  ),
  "feedback, twice as large": feedback(
    [{ ...SHIFT, shiftX: 0, zoom: 2 }],
    { moments: each(0, 1) },
    150,
  ),
  "feedback, half as large, in front": {
    ...sceneOf("feedback", { ...SHIFT, shiftX: 0, zoom: 0.5, hueShift: 120, front: true }, FLAT_PICTURE),
    moments: each(0, 1),
  },
  "feedback, a hue shift": feedback([{ ...SHIFT, hueShift: 120, through: 0 }], { moments: each(0, 2) }),
  ...Object.fromEntries(
    Object.entries({ "": {}, ", nothing through": { through: 0 }, ", in front": { front: true } }).map(
      ([name, fields]) => [
        `feedback of light on dark${name}`,
        { ...sceneOf("feedback", { ...SHIFT, ...fields }, LIGHT_AND_DARK), moments: each(0, 2) },
      ],
    ),
  ),
  "light and dark": { layers: [{ picture: LIGHT_AND_DARK }] },
};

/** Ten slices, each three steps older than the one above it. */
const SLICES = { type: "time_slice", length: 27, sliceSize: 20 };
/** All of the scene is filled from there on to the right. It moves five pixels in each step. */
const edgeAt = (step: number) => ({ panX: 0.5 + (5 * step) / 300 });
const edgeSteps = (from: number, to: number, stride = 1): Moment[] =>
  each(from, to)
    .filter((_, i) => i % stride === 0)
    .map((moment) => ({ ...moment, layers: [edgeAt(moment.time)] }));
const timeSlice = (
  fields: object = {},
  scene: Partial<SceneRequest> = {},
  before: ShaderRequest[] = [],
  after: ShaderRequest[] = [],
): SceneRequest => ({
  layers: [{ picture: FLAT_PICTURE, ...edgeAt(0), shaders: [...before, { ...SLICES, ...fields }, ...after] }],
  moments: edgeSteps(0, 30),
  ...scene,
});

/** All of these look the same. */
export const SAME_SLICES: Record<string, SceneRequest> = {
  "on the scene": onSceneToo(timeSlice()),
  "drawn a second time": timeSlice(),
  "under a shader on the scene": timeSlice({}, { shaders: [{ type: "adjustment" }] }),
  "after a shader that needs room": timeSlice({}, {}, [ROOM]),
  "before a shader that needs room": timeSlice({}, {}, [], [ROOM]),
  "in floats": timeSlice({}, { floats: true }),
  "drawn many times": timeSlice({}, {
    moments: edgeSteps(0, 30).flatMap((moment) => [
      moment,
      { ...moment, time: moment.time + 0.4 },
      { ...moment, time: moment.time + 0.8 },
    ]),
  }),
  "with steps that weren't drawn": timeSlice({}, { moments: edgeSteps(0, 30, 3) }),
  "after much more than a second": timeSlice({}, {
    moments: [...each(0, 99).map((moment) => ({ ...moment, layers: [edgeAt(moment.time % 7)] })), ...edgeSteps(0, 30).map((moment) => ({ ...moment, time: moment.time + 100 }))],
  }),
  "edited while time stands still": timeSlice({}, {
    moments: edgeSteps(0, 30).flatMap((moment) => [{ ...moment, layers: [edgeAt(50)] }, moment]),
  }),
  "with another length for a moment": timeSlice({}, {
    moments: [
      ...edgeSteps(0, 15),
      { time: 15, onLayers: [[{ length: 2 }]] },
      { time: 15, onLayers: [[{ length: 27 }]] },
      ...edgeSteps(16, 30),
    ],
  }),
  "in an export": timeSlice({}, {
    moments: [...edgeSteps(0, 20), { ...edgeSteps(0, 0)[0]!, apart: "begins" }, ...edgeSteps(1, 30)],
  }),
  "after an export": timeSlice({}, {
    moments: [
      ...edgeSteps(0, 15),
      { time: 0, apart: "begins", layers: [edgeAt(50)] },
      ...each(1, 40),
      { ...edgeSteps(16, 16)[0]!, apart: "ends" },
      ...edgeSteps(17, 30),
    ],
  }),
  "after time jumps back": timeSlice({}, { moments: [...edgeSteps(20, 60), ...edgeSteps(0, 30)] }),
};

/** In these only the picture of now is seen. */
export const NO_SLICES: Record<string, SceneRequest> = {
  "with a length of 0": timeSlice({ length: 0, sliceSize: 0 }),
  "with a length below 0": timeSlice({ length: -5 }),
  "with a length that is no number": timeSlice({ length: NaN }),
  "with slices larger than the scene": timeSlice({ sliceSize: 500 }),
  "time jumps back": timeSlice({}, { moments: [...edgeSteps(3, 40), { time: 1, layers: [edgeAt(30)] }] }),
  "time jumps far ahead": timeSlice({}, { moments: [...edgeSteps(0, 9), { time: 60, layers: [edgeAt(30)] }] }),
  "in an export that just began": timeSlice({}, {
    moments: [...edgeSteps(0, 9), { time: 10, apart: "begins", layers: [edgeAt(30)] }],
  }),
  "the shader hidden and shown again on a layer": timeSlice({}, {
    moments: [...edgeSteps(0, 30), ...hideAndShow(31, "onLayers")],
  }),
  "the shader hidden and shown again on the scene": onSceneToo(
    timeSlice({}, { moments: [...edgeSteps(0, 30), ...hideAndShow(31, "shaders")] }),
  ),
  "a signal refreshes it": timeSlice(
    // It is 1 at the end.
    { signaledFields: { refresh: "scene.elapsedTime" } },
  ),
};

/** With settings that are 0, or that nobody can choose but a signal can give. */
export const ODD_SLICES: Record<string, object> = {
  "slices below 0": { sliceSize: -3 },
  "slices thinner than a pixel": { sliceSize: 0.3 },
  "an endless length and angle": { length: 1e9, angle: 1e9 },
  "all of it no number": { length: NaN, angle: NaN, sliceSize: NaN },
  "slices by brightness": { sliceSize: 0.5, delayBy: "brightness" },
};

const GREY = asAddress(paintTwoColours([128, 128, 128], [128, 128, 128]));
const timeSlices: Record<string, SceneRequest> = {
  "time_slice, the picture of now": { layers: [{ picture: FLAT_PICTURE, ...edgeAt(30) }] },
  "time_slice of an edge": timeSlice(),
  ...Object.fromEntries(
    Object.entries(SAME_SLICES).map(([name, scene]) => [`time_slice ${name}`, scene]),
  ),
  ...Object.fromEntries(
    Object.entries(NO_SLICES).map(([name, scene]) => [`time_slice, ${name}`, scene]),
  ),
  ...Object.fromEntries(
    Object.entries(ODD_SLICES).map(([name, fields]) => [
      `time_slice with ${name}`,
      { ...sceneOf("time_slice", fields), moments: each(0, 5) },
    ]),
  ),
  "time_slice, smooth": timeSlice({ sliceSize: 0 }),
  "time_slice, smooth, between two steps": timeSlice({ sliceSize: 0 }, {
    moments: edgeSteps(0, 30).flatMap((moment) => [moment, { time: moment.time + 0.5, layers: [edgeAt(moment.time + 0.5)] }]),
  }),
  "time_slice after five steps": timeSlice({}, { moments: edgeSteps(0, 5) }),
  "time_slice upwards": timeSlice({ angle: 270 }),
  "time_slice to the right": onSceneToo(timeSlice({ angle: 0, length: 28 })),
  "time_slice to the left": onSceneToo(timeSlice({ angle: 180, length: 28 })),
  "time_slice to the right, of a layer": timeSlice({ angle: 0, length: 28 }),
  "time_slice by brightness": {
    layers: [{ picture: GREY }, { picture: FLAT_PICTURE, ...smallAt(40) }],
    shaders: [{ type: "time_slice", sliceSize: 1, delayBy: "brightness" }],
    moments: each(0, 30).map((moment) => ({ ...moment, layers: [{}, smallAt(40 + 7 * moment.time)] })),
  },
  "a grey picture": { layers: [{ picture: GREY }] },
  // Its copies are a third as wide and high as the scene.
  "time_slice, still, with small copies": { ...sceneOf("time_slice"), longestSide: 400, moments: each(0, 40) },
  "time_slice, with small copies": timeSlice({}, { longestSide: 400 }),
};

const MOVEMENT = { type: "movement_extraction", delay: 2, softness: 0 };
/** Where it is at the steps 0 to 3. At step 3 it is compared with step 1, when it was 40 pixels further to the left. */
const MOVEMENT_WAY = [20, 60, 80, 100];
const movementMoments = (places = MOVEMENT_WAY.map((x) => smallAt(x))): Moment[] =>
  places.map((layer, time) => ({ time, layers: [layer] }));

const movement = (
  shaders: ShaderRequest[] = [MOVEMENT],
  scene: Partial<SceneRequest> = {},
): SceneRequest => ({
  layers: [{ picture: FLAT_PICTURE, ...smallAt(20), shaders }],
  moments: movementMoments(),
  ...scene,
});
const outside = smallAt(-100);

/** All of these look the same. */
export const SAME_MOVEMENTS: Record<string, SceneRequest> = {
  "on the scene": {
    layers: [{ picture: FLAT_PICTURE, ...smallAt(20) }],
    shaders: [MOVEMENT],
    moments: movementMoments(),
  },
  "under a shader on the scene": movement([MOVEMENT], {
    shaders: [{ type: "adjustment" }],
  }),
  "after a shader that needs room": movement([ROOM, MOVEMENT]),
  "before a shader that needs room": movement([MOVEMENT, ROOM]),
  "of something black": movement([
    { type: "adjustment", brightness: 0 },
    { ...MOVEMENT, show: "colour", color: "#c83c78" },
  ]),
  "drawn many times": movement([MOVEMENT], {
    moments: [0, 0.4, 1, 1.5, 2, 2.3, 2.9, 3, 3.2, 3.8].map((time) => ({
      time,
      layers: [
        // What is between two steps is seen only then.
        smallAt(time > 3 ? 100 : MOVEMENT_WAY[Math.floor(time)]! + 5 * (time % 1)),
      ],
    })),
  }),
  "edited while time stands still": movement([MOVEMENT], {
    moments: [
      { time: 0, layers: [smallAt(20)] },
      { time: 1, layers: [smallAt(200)] },
      { time: 1, layers: [smallAt(60)] },
      { time: 2, layers: [smallAt(80)] },
      { time: 3, layers: [smallAt(200)] },
      { time: 3, layers: [smallAt(100)] },
    ],
  }),
  "after steps that weren't drawn": movement([MOVEMENT], {
    moments: [
      { time: 0, layers: [smallAt(20)] },
      { time: 1, layers: [smallAt(60)] },
      { time: 9, layers: [smallAt(100)] },
    ],
  }),
  "after an export": movement([MOVEMENT], {
    moments: [
      ...movementMoments().slice(0, 3),
      { time: 0, layers: [smallAt(150)], apart: "begins" },
      { time: 1, layers: [smallAt(200)] },
      { time: 3, layers: [smallAt(100)], apart: "ends" },
    ],
  }),
  // The delay is 1 at first, and 2 from step 3 on.
  "with a delay that a signal makes longer": movement(
    [{ ...MOVEMENT, signaledFields: { delay: "modulator.ring_1" } }],
    {
      modulators: [
        {
          type: "ring",
          name: "ring_1",
          aFactor: 200,
          signaledFields: { valueA: "scene.elapsedRatio" },
        },
      ],
    },
  ),
};

/** In these nothing is seen. */
export const NO_MOVEMENTS: Record<string, SceneRequest> = {
  "before there is a picture to compare with": movement([MOVEMENT], {
    moments: movementMoments().slice(0, 2),
  }),
  "time jumps back": movement([MOVEMENT], {
    moments: [...movementMoments(), { time: 1, layers: [smallAt(150)] }],
  }),
  "in an export that just began": movement([MOVEMENT], {
    moments: [...movementMoments(), { time: 4, layers: [smallAt(150)], apart: "begins" }],
  }),
  "the shader hidden and shown again on a layer": movement([MOVEMENT], {
    moments: [
      ...movementMoments(),
      ...hideAndShow(4, "onLayers"),
      { time: 6, layers: [smallAt(150)] },
    ],
  }),
  "the shader hidden and shown again on the scene": {
    ...movement([]),
    shaders: [MOVEMENT],
    moments: [
      ...movementMoments(),
      ...hideAndShow(4, "shaders"),
      { time: 6, layers: [smallAt(150)] },
    ],
  },
  "it stood still for a while": movement([{ ...MOVEMENT, show: "difference" }], {
    moments: movementMoments([20, 60, 100, 100, 100].map((x) => smallAt(x))),
  }),
  "it was moved while time stood still, and then time goes on": movement([MOVEMENT], {
    moments: [
      ...movementMoments(),
      { time: 3, layers: [smallAt(200)] },
      { time: 4 },
      { time: 5 },
    ],
  }),
  "it left the scene a while ago": movement([{ ...MOVEMENT, show: "difference" }], {
    moments: movementMoments([smallAt(60), smallAt(20), outside, outside, outside]),
  }),
  "it shrank to nothing a while ago": movement([{ ...MOVEMENT, show: "difference" }], {
    moments: movementMoments([60, 60, 60, 60, 60].map((x, i) => smallAt(x, 100, i < 2 ? 0.2 : 0))),
  }),
  "it changes less than the threshold": {
    layers: [{ picture: FLAT_PICTURE }],
    shaders: [{ type: "adjustment" }, { type: "movement_extraction" }],
    moments: [1, 1, 1, 1.05].map((brightness, time) => ({ time, shaders: [{ brightness }] })),
  },
};

/** Another layer, which isn't seen, moves by so many pixels in each step. */
const guideAt = (x: number, y = 0) => ({ panX: 0.5 + x / 300, panY: 0.5 + y / 200 });
const DRAG = { type: "datamosh", layer: 1, healing: 0, threshold: 0 };
const guided = (
  shaders: ShaderRequest[] = [DRAG],
  scene: Partial<SceneRequest> = {},
  picture = PLACES,
): SceneRequest => ({
  layers: [{ picture, shaders }, { picture: COLOURS, visible: false }],
  moments: guideMoments(),
  ...scene,
});
/** By 20 pixels to the right, and 10 down. */
const guideMoments = (from = 0, steps = 5): Moment[] =>
  Array.from({ length: steps + 1 }, (_, i) => ({
    time: from + i,
    layers: [{}, guideAt(4 * i, 2 * i)],
  }));
const onSceneInstead = ({ layers, ...rest }: SceneRequest): SceneRequest => ({
  ...rest,
  layers: layers.map((layer) => ({ ...layer, shaders: [] })),
  shaders: layers[0]!.shaders,
});

/** All of these look the same. */
export const SAME_DRAGS: Record<string, SceneRequest> = {
  "on the scene": onSceneInstead(guided()),
  "drawn a second time": guided(),
  "under a shader on the scene": guided([DRAG], { shaders: [{ type: "adjustment" }] }),
  "after a shader that needs room": guided([ROOM, DRAG]),
  "before a shader that needs room": guided([DRAG, ROOM]),
  "drawn many times": guided([DRAG], {
    moments: guideMoments().flatMap((moment) => [
      moment,
      { time: moment.time + 0.4, layers: [{}, guideAt(100)] },
      { time: moment.time + 0.8, layers: [{}, guideAt(-40)] },
    ]),
  }),
  "edited while time stands still": guided([DRAG], {
    moments: guideMoments().flatMap((moment) => [
      { time: moment.time, layers: [{}, guideAt(-30, 20)] },
      moment,
    ]),
  }),
  "after an export": guided([DRAG], {
    moments: [
      ...guideMoments().slice(0, 3),
      { time: 0, apart: "begins" },
      { time: 1, layers: [{}, guideAt(50)] },
      { time: 2, layers: [{}, guideAt(20)], apart: "ends", undrawn: true },
      ...guideMoments().slice(3),
    ],
  }),
  "in an export": guided([DRAG], {
    moments: [
      ...guideMoments(7),
      { ...guideMoments()[0]!, apart: "begins" },
      ...guideMoments().slice(1),
    ],
  }),
};

/** In these the true picture is seen. */
export const NO_DRAGS: Record<string, SceneRequest> = {
  "time jumps back": guided([DRAG], { moments: [...guideMoments(3), { time: 1 }] }),
  "time jumps far ahead": guided([DRAG], { moments: [...guideMoments(), { time: 60 }] }),
  "in an export that just began": guided([DRAG], {
    moments: [...guideMoments(), { time: 6, apart: "begins" }],
  }),
  "the shader hidden and shown again on a layer": guided([DRAG], {
    moments: [...guideMoments(), ...hideAndShow(6, "onLayers")],
  }),
  "the shader hidden and shown again on the scene": onSceneInstead(
    guided([DRAG], { moments: [...guideMoments(), ...hideAndShow(6, "shaders")] }),
  ),
  "a signal refreshes it": guided(
    // It is 1 at the end.
    [{ ...DRAG, signaledFields: { refresh: "scene.elapsedTime" } }],
    { moments: guideMoments(25) },
  ),
  "nothing moves": guided([{ ...DRAG, layer: undefined }]),
  "at strength 0": guided([{ ...DRAG, strength: 0 }]),
  "of a background, which never moves": {
    ...guided(),
    layers: [
      { picture: PLACES, shaders: [DRAG] },
      { type: "background", picture: "", color: "#c04080", visible: false },
    ],
  },
  "its other layer is removed, and it moves by itself again": guided([DRAG], {
    then: [{}, "removed"],
    moments: [0, 1, 2].map((time) => ({ time })),
  }),
};

/** One colour that turns into another where it is, and what is seen some steps later. */
const changing = (fields: object, steps = 10): SceneRequest => ({
  layers: [{ picture: FLAT_PICTURE }],
  shaders: [{ type: "adjustment" }, { type: "datamosh", ...fields }],
  moments: [
    { time: 0 },
    ...Array.from({ length: steps }, (_, i) => ({
      time: i + 1,
      shaders: [{ brightness: 0.5 }],
    })),
  ],
});
export const HEALINGS: Record<string, [fields: object, ofTheNew: number]> = {
  "never heals": [{ healing: 0 }, 0],
  "heals little by little": [{ healing: 0.1 }, 1 - 0.9 ** 10],
  "is the true picture": [{ healing: 1 }, 1],
};

const mosh = (fields: object = {}, scene: Partial<SceneRequest> = {}): SceneRequest => ({
  layers: [
    {
      picture: TEST_PICTURE,
      ...smallAt(60, 100, 0.4),
      shaders: [{ type: "datamosh", healing: 0, ...fields }],
    },
  ],
  moments: Array.from({ length: 21 }, (_, i) => ({
    time: i,
    layers: [smallAt(60 + 6 * i, 100, 0.4)],
  })),
  ...scene,
});
const datamoshes: Record<string, SceneRequest> = {
  "the places": { layers: [{ picture: PLACES }] },
  "datamosh of another layer": guided(),
  "datamosh of another layer, twice as strong": guided([{ ...DRAG, strength: 2 }]),
  "datamosh of another layer, on blocks of 4": guided([{ ...DRAG, blockSize: 4 }]),
  "datamosh of another layer, on blocks of 64": guided([{ ...DRAG, blockSize: 64 }]),
  "datamosh of another layer, slower than the threshold": guided([{ ...DRAG, threshold: 6 }]),
  "datamosh of a slow layer": guided([DRAG], {
    moments: Array.from({ length: 41 }, (_, i) => ({
      time: i,
      layers: [{}, guideAt(i / 2)],
    })),
  }),
  ...Object.fromEntries(
    Object.entries(SAME_DRAGS).map(([name, scene]) => [`datamosh ${name}`, scene]),
  ),
  ...Object.fromEntries(
    Object.entries(NO_DRAGS).map(([name, scene]) => [`datamosh, ${name}`, scene]),
  ),
  ...Object.fromEntries(
    Object.entries(HEALINGS).map(([name, [fields]]) => [`datamosh ${name}`, changing(fields)]),
  ),
  "datamosh of a picture that stands still": {
    layers: [{ picture: TEST_PICTURE }],
    shaders: [{ type: "datamosh", threshold: 0 }],
    moments: Array.from({ length: 10 }, (_, time) => ({ time })),
  },
  "datamosh of something that moves over nothing": mosh(),
  "something that moved over nothing": {
    layers: [{ picture: TEST_PICTURE, ...smallAt(180, 100, 0.4) }],
  },
  // Nothing is there when it begins, and the picture has to be seen although it never heals.
  "datamosh of a picture that loads late": {
    layers: [{ type: "background", picture: "", color: "#203040" }, { picture: "" }],
    shaders: [{ type: "datamosh", healing: 0 }],
    then: [{}, { picture: another(PLACES, "late") }],
    moments: [{ time: 1 }, { time: 2 }],
  },
};

/** What a strobe does with one colour at these times, in seconds, and whether that is a flash. */
export const STROBE_TIMES: [time: number, flashes: boolean, fields: object][] = [
  // Two flashes per second, each a quarter of a second long.
  [0, false, {}],
  [0.24, false, {}],
  [0.25, true, {}],
  [0.49, true, {}],
  [0.5, false, {}],
  [0.76, true, {}],
  [7.2, false, {}],
  [7.4, true, {}],
  // Back again.
  [0.1, false, {}],
  // The times of frames 9, 10 and 15 of an export.
  [9 / 30, true, { speed: 3 }],
  [10 / 30, false, { speed: 3 }],
  [15 / 30, true, { speed: 3 }],
  [0.39, false, { flash: 0.2 }],
  [0.41, true, { flash: 0.2 }],
  [0.49, false, { flash: 0 }],
  [0, true, { flash: 1 }],
  [9.9, false, { speed: 0 }],
];
export const STROBE_MODES = ["colour", "negative", "transparent"];
export const strobeName = (
  mode: string,
  [time, , fields]: (typeof STROBE_TIMES)[number],
  place: string,
) => `strobe, ${mode}, ${place}, at ${time} s with ${JSON.stringify(fields)}`;
const strobes = Object.fromEntries(
  STROBE_MODES.flatMap((mode) =>
    STROBE_TIMES.flatMap((moment): [string, SceneRequest][] => {
      const [time, , fields] = moment;
      const all = { mode, color: "#ff0fc3", ...fields };
      const scene = { ...sceneOf("strobe", all, FLAT_PICTURE), time };
      return [
        [strobeName(mode, moment, "on the scene"), scene],
        [strobeName(mode, moment, "on a layer"), onLayer(scene)],
      ];
    }),
  ),
);

/** On a picture whose colours say where they are from. */
export const KALEIDOSCOPES: Record<
  string,
  { segments: number; angle: number; zoom: number; panX: number; panY: number }
> = {
  "as it is by default": { segments: 6, angle: 0, zoom: 1, panX: 0.5, panY: 0.5 },
  "with one segment": { segments: 1, angle: 0, zoom: 1, panX: 0.5, panY: 0.5 },
  "with an odd number": { segments: 5, angle: 0, zoom: 1, panX: 0.5, panY: 0.5 },
  "with many": { segments: 24, angle: 0, zoom: 1, panX: 0.5, panY: 0.5 },
  "with an angle": { segments: 6, angle: 100, zoom: 1, panX: 0.5, panY: 0.5 },
  "with an angle below 0": { segments: 4, angle: -30, zoom: 1, panX: 0.5, panY: 0.5 },
  closer: { segments: 6, angle: 0, zoom: 2, panX: 0.5, panY: 0.5 },
  "further away": { segments: 6, angle: 0, zoom: 0.4, panX: 0.5, panY: 0.5 },
  "with its centre elsewhere": { segments: 6, angle: 0, zoom: 1, panX: 0.2, panY: 0.7 },
  "with everything else": { segments: 3, angle: 250, zoom: 1.3, panX: 0.9, panY: 0.35 },
};

const kaleidoscope = (
  picture: string,
  layer: Partial<LayerRequest>,
  fields: object = {},
  before: ShaderRequest[] = [],
): SceneRequest => ({
  layers: [
    { picture, ...layer, shaders: [...before, { type: "kaleidoscope", ...fields }] },
  ],
});
const TURNED_PATTERN = { segments: 5, angle: 77, panX: 0.4 };

/** Layers whose edges are on whole pixels, between them, outside the scene, and one that is too large to be drawn as a whole. */
export const FLAT_LAYERS: Record<string, Partial<LayerRequest>> = {
  small: { scale: 0.5 },
  "between pixels": { scale: 0.5, panX: 0.4 + 0.3 / 300, panY: 0.4 + 0.7 / 200 },
  "partly outside": { scale: 0.5, panX: 0.1, panY: 0.9 },
  "large and partly outside": { scale: 3, panX: 1.2, panY: 0.4 },
};

/** Pictures whose edges, if they have any, are straight, or as fine as the pixels. */
export const NOTHING_TO_SMOOTH: Record<string, string> = {
  "a flat picture": FLAT_PICTURE,
  "an upright edge": RED_AND_CYAN,
  "a rectangle with nothing around it": RECTANGLE,
  "pixels in turn": PIXELS_IN_TURN,
  "single pixels": SINGLE_PIXELS,
};

const slopes = Object.fromEntries(
  SLOPES.flatMap((slope) =>
    [false, true].flatMap((transparent): [string, SceneRequest][] => {
      const picture = asAddress(paintSlope(slope, transparent));
      const name = `a slope of ${slope}${transparent ? " with nothing above" : ""}`;
      return [
        [name, { layers: [{ picture }] }],
        [`antialias of ${name}`, sceneOf("antialias", {}, picture)],
      ];
    }),
  ),
);
const SLOPE = asAddress(paintSlope(SLOPES[0]!, false));
/** Around a small layer, so that there is room for it on all sides. */
const outerGlow = (fields: object, picture = FLAT_PICTURE): SceneRequest => ({
  layers: [
    { picture, scale: 0.5, shaders: [{ type: "outer_glow", strength: 1, ...fields }] },
  ],
});

/** Up to 2 it is worked out in one go, and the others in ever smaller pictures. */
export const BLUR_RADII = [1, 2, 3, 6, 12, 25, 40];
const blur = (fields: object, picture = FLAT_PICTURE): SceneRequest => ({
  layers: [{ picture, scale: 0.5, shaders: [{ type: "blur", ...fields }] }],
});

/** The upper one covers the middle of the lower one. */
const twoLayers = (
  lower: Partial<LayerRequest> = {},
  scene: Partial<SceneRequest> = {},
): SceneRequest => ({
  layers: [
    { picture: TEST_PICTURE, ...lower },
    { picture: FLAT_PICTURE, scale: 0.5 },
  ],
  ...scene,
});

/** A file whose modulator moves a layer, and changes a shader on it and one on the scene. */
const FILE: SceneRequest = {
  opened: true,
  layers: [
    {
      picture: TEST_PICTURE,
      scale: 0.8,
      signaledFields: { panX: "modulator.ring_1" },
      shaders: [
        {
          type: "pixelate",
          signaledFields: { redDryWet: "modulator.ring_1" },
        },
      ],
    },
    { picture: FLAT_PICTURE, scale: 0.3 },
  ],
  shaders: [
    { type: "negative", signaledFields: { greenDryWet: "modulator.ring_1" } },
  ],
  modulators: [{ type: "ring", name: "ring_1", valueA: 0.3 }],
};

/** The same file before it was changed: everything has another value. */
const FILE_BEFORE: SceneRequest = {
  opened: true,
  layers: [
    {
      picture: MASK_PICTURE,
      shaders: [{ type: "pixelate", redDryWet: 0 }],
    },
    { picture: TEST_PICTURE, scale: 0.5, panX: 0.2 },
  ],
  shaders: [{ type: "negative", redDryWet: 0, blueDryWet: 0 }],
  modulators: [{ type: "ring", name: "ring_1", valueA: 0.7 }],
};

/** Another file, which has a modulator of the same name. */
const OTHER_FILE: SceneRequest = {
  opened: true,
  layers: [
    {
      picture: RECTANGLE,
      signaledFields: { scale: "modulator.ring_1" },
      shaders: [{ type: "bnw" }],
    },
  ],
  shaders: [{ type: "posterize" }, { type: "pixelate" }],
  modulators: [
    { type: "lfo", name: "lfo_1" },
    { type: "ring", name: "ring_1", valueA: 0.9 },
  ],
};

const MOVED: Partial<LayerRequest>[] = [{ panY: 0.3 }, { panX: 0.8 }];

/** What files from before the summer of 2026 lack, and some from the first weeks. */
const ADDED_FIELDS = [
  "signaledFields",
  "boundingBox",
  "fillCanvas",
  "rotation",
  "anchorX",
  "anchorY",
  "video.angle",
  "alphaDryWet",
];

const ADDED_TO: Record<string, string[]> = {
  bayer_dithering: ["pixelSize"],
  bichromatic_split: ["steps", "flatColors"],
  crosses: ["not"],
  luma_key: ["lowThreshold", "topThreshold"],
  montecarlo: ["not"],
  posterize: ["threshold"],
  primary_dithering: ["black", "white", "color1", "color2", "color3"],
};

const old = (type: string, fields: object = {}): SceneRequest => ({
  ...sceneOf(type, fields),
  opened: true,
  without: [...ADDED_FIELDS, ...(ADDED_TO[type] ?? [])],
});

const BLEND_OWN = [
  [51, 102, 204],
  [204, 153, 51],
] as const;
const BLEND_OTHER = [102, 153, 204] as const;
/** In fifths of 255, the left half is 1, 2, 4 and the right half 4, 3, 1. The other layer is 2, 3, 4. */
const blendPicture = (alpha?: number) =>
  asAddress(paintTwoColours([...BLEND_OWN[0]], [...BLEND_OWN[1]], alpha));
const blendOther = (alpha?: number) =>
  asAddress(paintTwoColours([...BLEND_OTHER], [...BLEND_OTHER], alpha));

/** What each mode makes of these colours on the left and on the right, worked out by hand. */
export const BLENDS: Record<string, [left: number[], right: number[]]> = {
  normal: [[102, 153, 204], [102, 153, 204]],
  multiply: [[20.4, 61.2, 163.2], [81.6, 91.8, 40.8]],
  screen: [[132.6, 193.8, 244.8], [224.4, 214.2, 214.2]],
  overlay: [[40.8, 122.4, 234.6], [193.8, 173.4, 81.6]],
  add: [[153, 255, 255], [255, 255, 255]],
  subtract: [[0, 0, 0], [102, 0, 0]],
  difference: [[51, 51, 0], [102, 0, 153]],
  lighten: [[102, 153, 204], [204, 153, 204]],
  darken: [[51, 102, 204], [102, 153, 51]],
};
/** The colours that the modes are tried on, left and right. */
export const BLENDED = BLEND_OWN;

const everyChannel = (mode: string) => ({
  redMode: mode,
  greenMode: mode,
  blueMode: mode,
});

const blendOf = (
  fields: object,
  { own = 255, other = 255 }: { own?: number; other?: number } = {},
): SceneRequest => ({
  layers: [
    { picture: blendPicture(own) },
    { picture: blendOther(other), visible: false },
  ],
  shaders: [{ type: "rgblend", layer: 1, ...fields }],
});

const blends: Record<string, SceneRequest> = {
  ...Object.fromEntries(
    Object.keys(BLENDS).flatMap((mode) => {
      const fields = everyChannel(mode);
      return [
        [`rgblend, ${mode}`, blendOf(fields)],
        [`rgblend, ${mode}, half transparent`, blendOf(fields, { own: 128 })],
        [
          `rgblend, ${mode}, with a half transparent layer`,
          blendOf(fields, { other: 128 }),
        ],
        [
          `rgblend, ${mode}, with a transparent layer`,
          blendOf(fields, { other: 0 }),
        ],
      ];
    }),
  ),
  "rgblend, a mode for each": blendOf({
    redMode: "add",
    greenMode: "multiply",
    blueMode: "difference",
  }),
  "rgblend, only red": blendOf({
    ...everyChannel("multiply"),
    greenDryWet: 0,
    blueDryWet: 0,
  }),
  "rgblend, only green": blendOf({
    ...everyChannel("multiply"),
    redDryWet: 0,
    blueDryWet: 0,
  }),
  "rgblend, only blue": blendOf({
    ...everyChannel("multiply"),
    redDryWet: 0,
    greenDryWet: 0,
  }),
  "rgblend, a mode that it doesn't know": blendOf(everyChannel("glow")),
  "rgblend with a layer that has a shader": {
    ...sceneOf("rgblend"),
    layers: sceneOf("rgblend").layers.map((layer, i) =>
      i === 1 ? { ...layer, shaders: [{ type: "negative" }] } : layer,
    ),
  },
};

/** Values for Recolour that one pair of Dual Recolour is compared with. */
export const RECOLOURS: Record<string, object> = {
  "a hard colour": {},
  "a half transparent colour": { toColor: "#0f9fff40" },
  "only the hue": { onlyHue: true },
  "only the saturation": { onlySaturation: true },
  "only the lightness": { onlyLightness: true },
  "hue and lightness": { onlyHue: true, onlyLightness: true },
};
/** With the same values as Recolour in one pair, while the other matches nothing. */
const pairAsRecolour = (pair: 1 | 2, { fromColor, toColor, threshold, ...only }: any) => ({
  ...only,
  threshold1: -1,
  threshold2: -1,
  [`fromColor${pair}`]: fromColor,
  [`toColor${pair}`]: toColor,
  [`threshold${pair}`]: threshold,
});

/** Of a palette with colours, with greys, and with both. */
const COLOUR_PALETTE = { color1: "#ff0f4b", color2: "#ffd60f", color3: "#0fff8b", color4: "#0f9fff", color5: "#a70fff" };
const GREY_PALETTE = { color1: "#000000", color2: "#404040", color3: "#808080", color4: "#c0c0c0", color5: "#ffffff" };
const MIXED_PALETTE = { color1: "#ff0000", color2: "#0000ff", color3: "#000000", color4: "#808080", color5: "#ffffff" };
export const PALETTES = { colours: COLOUR_PALETTE, greys: GREY_PALETTE, both: MIXED_PALETTE };
const ONLY = {
  hue: { onlyHue: true },
  saturation: { onlyHue: false, onlySaturation: true },
  lightness: { onlyHue: false, onlyLightness: true },
  whole: { onlyHue: false },
};
const palettes: Record<string, SceneRequest> = Object.fromEntries(
  Object.entries(PALETTES).flatMap(([kind, palette]) =>
    Object.entries(ONLY).map(([only, fields]) => [
      `palette_recolour, ${kind}, ${only}`,
      sceneOf("palette_recolour", { ...palette, ...fields }, COLOURS),
    ]),
  ),
);

const dualRecolours: Record<string, SceneRequest> = {
  ...Object.fromEntries(
    Object.entries(RECOLOURS).flatMap(([name, values]) => {
      const fields = { fromColor: "#e04030", toColor: "#0f9f5f", threshold: 0.35, ...values };
      const picture = HALF_TRANSPARENT_COLOURS;
      return [
        [`recolour, ${name}`, sceneOf("recolour", fields, COLOURS)],
        [`recolour, ${name}, half transparent`, sceneOf("recolour", fields, picture)],
        ...([1, 2] as const).flatMap((pair) => {
          const same = pairAsRecolour(pair, fields);
          return [
            [`dual_recolour, pair ${pair}, ${name}`, sceneOf("dual_recolour", same, COLOURS)],
            [`dual_recolour, pair ${pair}, ${name}, half transparent`, sceneOf("dual_recolour", same, picture)],
          ];
        }),
      ];
    }),
  ),
  "red and blue": { layers: [{ picture: RED_AND_BLUE }] },
  "blue and red": { layers: [{ picture: BLUE_AND_RED }] },
  "dual_recolour, red and blue change places": sceneOf(
    "dual_recolour",
    RED_AND_BLUE_SWAPPED,
    RED_AND_BLUE,
  ),
  "dual_recolour, both match everything": sceneOf(
    "dual_recolour",
    { threshold1: 1, threshold2: 1 },
    COLOURS,
  ),
  "dual_recolour, both match everything, softly": sceneOf(
    "dual_recolour",
    { threshold1: 0.6, threshold2: 0.6, softness: 0.3 },
    COLOURS,
  ),
  "dual_recolour, twice the same": sceneOf(
    "dual_recolour",
    { fromColor2: "#000000", threshold1: 1, threshold2: 1 },
    COLOURS,
  ),
  "dual_recolour, one soft pair": sceneOf(
    "dual_recolour",
    { toColor1: "#ff0000", threshold1: 0.5, threshold2: -1, softness: 0.25 },
    COLOURS,
  ),
};

/** Their lightness is 0.4 on the left and 0.8 on the right. */
const SPLIT_OWN = [
  [102, 51, 0],
  [51, 204, 102],
] as const;
const splitPicture = (alpha?: number) =>
  asAddress(paintTwoColours([...SPLIT_OWN[0]], [...SPLIT_OWN[1]], alpha));
/** At lightness 1 the low one is 64, 128, 255 and the high one 255, 204, 102. */
const SPLIT_COLOURS = { lowColor: "#204080", highColor: "#ffcc66" };

/**
 * What Bichromatic Split makes of these colours on the left and on the right, worked out by hand. The low colour is a quarter
 * as red and half as green as it is blue, and the high one 0.8 times as green and 0.4 times as blue as it is red.
 */
export const SPLITS: Record<
  string,
  [fields: object, left: number[], right: number[]]
> = {
  smooth: [{}, [25.5, 51, 102], [204, 163.2, 81.6]],
  "1 step": [{ steps: 1 }, [31.9, 63.8, 127.5], [127.5, 102, 51]],
  "2 steps": [{ steps: 2 }, [0, 0, 0], [255, 204, 102]],
  "3 steps": [{ steps: 3 }, [31.9, 63.8, 127.5], [255, 204, 102]],
  "4 steps": [{ steps: 4 }, [21.3, 42.5, 85], [170, 136, 68]],
  "5 steps": [{ steps: 5 }, [31.9, 63.8, 127.5], [191.3, 153, 76.5]],
  "steps below 0": [{ steps: -3 }, [25.5, 51, 102], [204, 163.2, 81.6]],
  "very many steps": [{ steps: 1e30 }, [25.5, 51, 102], [204, 163.2, 81.6]],
  // The left is rounded up to 0.5, and the right to 1: past the threshold, but they stay on their side of it.
  "3 steps, a threshold below the level": [
    { steps: 3, threshold: 0.45 },
    [31.9, 63.8, 127.5],
    [255, 204, 102],
  ],
  "3 steps, a threshold below the last level": [
    { steps: 3, threshold: 0.9 },
    [31.9, 63.8, 127.5],
    [63.8, 127.5, 255],
  ],
  flat: [{ flatColors: true }, [32, 64, 128], [255, 204, 102]],
  "flat, all high": [
    { flatColors: true, threshold: 0.3 },
    [255, 204, 102],
    [255, 204, 102],
  ],
  "flat with steps": [
    { flatColors: true, steps: 2 },
    [32, 64, 128],
    [255, 204, 102],
  ],
};
/** The colours that these are tried on, left and right. */
export const SPLIT = SPLIT_OWN;

const splitOf = (fields: object, alpha?: number): SceneRequest => ({
  layers: [{ picture: splitPicture(alpha) }],
  shaders: [{ type: "bichromatic_split", ...SPLIT_COLOURS, ...fields }],
});

const splits: Record<string, SceneRequest> = {
  ...Object.fromEntries(
    Object.entries(SPLITS).flatMap(([name, [fields]]) => [
      [`bichromatic_split, ${name}`, splitOf(fields)],
      [`bichromatic_split, ${name}, on a layer`, onLayer(splitOf(fields))],
      [`bichromatic_split, ${name}, half transparent`, splitOf(fields, 128)],
      [`bichromatic_split, ${name}, off`, splitOf({ ...fields, ...OFF })],
    ]),
  ),
  "bichromatic_split, steps from a modulator": {
    ...splitOf({ steps: 0, signaledFields: { steps: "modulator.ring_1" } }),
    opened: true,
    modulators: [{ type: "ring", name: "ring_1", valueA: 4 }],
  },
};

/** What gives colours below 0, above 1 and brighter than alpha, and something after it that would show them. */
export const BEYOND: Record<string, ShaderRequest[]> = {
  "strong contrast": [{ type: "adjustment", contrast: 3 }, { type: "blur" }],
  "strong saturation": [{ type: "adjustment", saturation: 3 }, { type: "bnw" }],
  "too much of a shader": [
    { type: "adjustment", brightness: 4, ...ALL_OF_ALPHA, redDryWet: -0.5, greenDryWet: 1.5 },
    { type: "blur" },
  ],
  "alpha above 1": [
    { type: "adjustment", alpha: 2 },
    { type: "adjustment", alpha: 0.5 },
  ],
};

/** These use the place of the layer that they are on, or of another one, or where it was before. */
const USE_A_PLACE: Record<string, SceneRequest> = {
  ...Object.fromEntries(
    ["drop_shadow", "halftone", "moire", "outer_stroke", "rainbow_halo"].map((type) => [
      type,
      { layers: [{ picture: TEST_PICTURE, ...SMALL_BOTH[1], shaders: [{ type }] }] },
    ]),
  ),
  ...perReader((type) => masked(type, SMALL_BOTH), ""),
  "onion_skin ": onWay("onion_skin"),
  "movement_extraction ": onWay("movement_extraction"),
  "feedback ": onWay("feedback"),
  "time_slice ": onWay("time_slice"),
};
export const PLACED_SHADERS = Object.keys(USE_A_PLACE);

/** It is hidden on a small layer and on the scene, before a shader that needs room, and beside the same without it. */
const hiddenAndWithout = (type: string): [hidden: SceneRequest, without: SceneRequest] => {
  const { layers, shaders, ...rest } = sceneOf(type, { visible: false });
  const withShaders = (hidden: ShaderRequest[]): SceneRequest => ({
    ...rest,
    layers: layers.map((layer, i) => ({
      ...layer,
      ...(i === 0 ? { ...smallAt(100, 80, 0.4), shaders: [...hidden, ROOM] } : {}),
    })),
    shaders: [...hidden, ROOM],
  });
  return [withShaders(shaders!), withShaders([])];
};

const HALO = { type: "rainbow_halo" };
const haloOn = (
  place: "onLayers" | "shaders",
  shaders: ShaderRequest[],
  moments: Moment[] = [],
): SceneRequest => {
  const layer = { picture: TEST_PICTURE, ...smallAt(100, 80, 0.4) };
  return {
    ...(place === "onLayers"
      ? { layers: [{ ...layer, shaders }] }
      : { layers: [layer], shaders }),
    moments,
  };
};

/** The two of each look the same, and take as much work. */
export const HIDDEN: Record<string, [scene: SceneRequest, same: SceneRequest]> = {
  ...Object.fromEntries(AVAILABLE_SHADERS.map((type) => [type, hiddenAndWithout(type)])),
  ...Object.fromEntries(
    (["onLayers", "shaders"] as const).flatMap((place) => {
      const on = place === "onLayers" ? "a layer" : "the scene";
      const [hide, show] = [false, true].map((visible) => setFirst(place, { visible }));
      const hideAll = { visible: false };
      return [
        [
          `while it plays, on ${on}`,
          [haloOn(place, [HALO], [{ time: 1 }, { time: 2, ...hide }]), haloOn(place, [])],
        ],
        [
          `and shown again, on ${on}`,
          [
            haloOn(place, [HALO], [{ time: 1, ...hide }, { time: 2, ...show }]),
            haloOn(place, [HALO]),
          ],
        ],
        [
          `and shown between others, on ${on}`,
          [
            haloOn(place, [HALO, ROOM], [{ time: 1, ...hide }, { time: 2, ...show }]),
            haloOn(place, [HALO, ROOM]),
          ],
        ],
        [
          `like all others, on ${on}`,
          [
            haloOn(place, [HALO, ROOM, ONION], [
              { time: 1 },
              place === "onLayers"
                ? { time: 2, onLayers: [[hideAll, hideAll, hideAll]] }
                : { time: 2, shaders: [hideAll, hideAll, hideAll] },
            ]),
            haloOn(place, []),
          ],
        ],
      ] as [string, [SceneRequest, SceneRequest]][];
    }),
  ),
};

const readBackground = (color: string, shader: object): SceneRequest => ({
  layers: [
    { picture: FLAT_GREY },
    { type: "background", picture: "", color, visible: false },
  ],
  shaders: [{ layer: 1, ...shader } as ShaderRequest],
});
const NORMAL = {
  type: "rgblend",
  redMode: "normal",
  greenMode: "normal",
  blueMode: "normal",
};

const readBackgrounds: Record<string, SceneRequest> = {
  "rgblend with a background": readBackground("#c04080", NORMAL),
  "rgblend with a half transparent background": readBackground("#c0408080", NORMAL),
  "rgblend with a background that is removed": {
    ...readBackground("#c0408080", NORMAL),
    then: [{}, "removed"],
  },
  "mask_to a background": readBackground("#c04080", {
    type: "mask_to",
    inverse: true,
    lowThreshold: 0.1,
    topThreshold: 0.2,
  }),
  "mask_from a dark background": readBackground("#101010", { type: "mask_from" }),
  "mask_from a light background": readBackground("#f0f0f0", { type: "mask_from" }),
};

/** What a shader divides by, what 0 counts as there, and what the others are set to. */
export const DIVIDED_BY: Record<
  string,
  [type: string, field: string, counts: number, fields?: object]
> = {
  "pixelate, pixelSize": ["pixelate", "pixelSize", 1],
  "hlines, distance": ["hlines", "distance", 1],
  "vlines, distance": ["vlines", "distance", 1],
  "crosses, gridSize": ["crosses", "gridSize", 1],
  "hnoise, noiseSize": ["hnoise", "noiseSize", 1, { strength: 1 }],
  "hnoise, lineThickness": ["hnoise", "lineThickness", 1, { strength: 1 }],
  "adjustment, gamma": ["adjustment", "gamma", 0.0001],
  "light_split, power": ["light_split", "power", 0.0001],
  "light_split, power, inverse": ["light_split", "power", 0.0001, { inverse: true }],
};

/** By hand on the scene, and by a modulator on a layer that covers it. */
const divided = Object.fromEntries(
  Object.entries(DIVIDED_BY).flatMap(([name, [type, field, counts, fields]]) => {
    const byHand = (value: number) => sceneOf(type, { ...fields, [field]: value });
    const byModulator = (value: number): SceneRequest => ({
      ...onLayer(sceneOf(type, { ...fields, signaledFields: { [field]: "modulator.ring_1" } })),
      modulators: [{ type: "ring", name: "ring_1", valueA: value }],
    });
    return [
      [`${name} of 0`, byHand(0)],
      [`${name} of 0, from a modulator`, byModulator(0)],
      [`${name} of what 0 counts as`, byHand(counts)],
      [`${name} of -7, from a modulator`, byModulator(-7)],
      [`${name} of 7`, byHand(7)],
    ];
  }),
);

/** On a layer of 150 x 100 pixels in the middle, which melts as a whole. */
const drip = (
  fields: object,
  { modulators, seed, shaders, moments, ...layer }: any = {},
): SceneRequest => ({
  layers: [
    { picture: FLAT_PICTURE, scale: 0.5, ...layer, shaders: [{ type: "drip", ...fields }] },
  ],
  modulators,
  seed,
  shaders,
  moments,
});
const CURTAIN = { unevenness: 0, length: 30 };
/** Where the drips run to, and how far the layer goes with them on the left, at the top, on the right and at the bottom. */
export const DRIP_ANGLES: Record<number, [number, number, number, number]> = {
  0: [0, 0, 30, 0],
  90: [0, 0, 0, 30],
  180: [30, 0, 0, 0],
  [-90]: [0, 30, 0, 0],
  450: [0, 0, 0, 30],
};
const drips: Record<string, SceneRequest> = {
  ...Object.fromEntries(
    Object.keys(DRIP_ANGLES).map((angle) => [
      `drip, a curtain at ${angle}`,
      drip({ ...CURTAIN, angle: Number(angle) }),
    ]),
  ),
  "drip, a curtain of threads": drip({ ...CURTAIN, columnWidth: 1 }),
  "drip, a long curtain of narrow columns": drip({ unevenness: 0, length: 50, columnWidth: 5 }),
  "drip, a curtain, half transparent": drip(CURTAIN, { picture: HALF_TRANSPARENT_PICTURE }),
  "drip, a curtain from beyond the scene": drip(CURTAIN, { panY: -60 / 200 }),
  "drip, ragged": drip({ length: 45 }),
  "drip, a curtain, on the scene": {
    layers: [{ picture: FLAT_PICTURE, scale: 0.5 }],
    shaders: [{ type: "drip", ...CURTAIN }],
  },
  "drip, ragged, under a shader on the scene": drip(
    { length: 45 },
    { shaders: [{ type: "adjustment" }] },
  ),
  "drip, ragged, a while later": drip(
    { length: 45 },
    { moments: [{ time: 1 }, { time: 7 }, { time: 40 }] },
  ),
  "drip, ragged, moved": drip({ length: 45 }, { panX: 0.5 + 20 / 300, panY: 0.5 - 30 / 200 }),
  "drip, ragged, refreshed": drip({ length: 45 }, { seed: 0.7 }),
  "drip, ragged, its length from a modulator": drip(
    { length: 1, signaledFields: { length: "modulator.ring_1" } },
    { modulators: [{ type: "ring", name: "ring_1", valueA: 45 }] },
  ),
  "drip with columns of -14": drip({ length: 45, columnWidth: -14 }),
  "drip with columns of 0": drip({ length: 45, columnWidth: 0 }),
  "drip with columns of 1": drip({ length: 45, columnWidth: 1 }),
  "drip without a length": sceneOf("drip", { length: 0 }),
  "drip with a length below 0": sceneOf("drip", { length: -50 }),
  "drip of nothing bright enough": sceneOf("drip", { threshold: 1 }),
  "drip of nothing dark enough": sceneOf("drip", { threshold: 0, meltDark: true }),
};

/** On a layer of 150 x 100 pixels in the middle. */
/** On a layer of 150 x 100 pixels in the middle, in one colour. */
const edges = (
  fields: object,
  { modulators, shaders, ...layer }: any = {},
): SceneRequest => ({
  layers: [
    { picture: FLAT_PICTURE, scale: 0.5, ...layer, shaders: [{ type: "edges", ...fields }] },
  ],
  modulators,
  shaders,
});
const THICK = { thickness: 6 };
/** Thickness and smoothing of lines around a disc. */
export const RINGS: [thickness: number, smoothing: number][] = [
  [1, 1],
  [3, 3],
  [7, 0],
  [9, 3],
  [30, 3],
  [60, 8],
];
const edgesScenes: Record<string, SceneRequest> = {
  ...Object.fromEntries(
    RINGS.map(([thickness, smoothing]) => [
      `edges, a ring of ${thickness} with ${smoothing}`,
      sceneOf("edges", { thickness, smoothing }, DISC),
    ]),
  ),
  "edges, one colour everywhere": sceneOf("edges", {}, FLAT_PICTURE),
  "edges, one colour everywhere, blurred much": sceneOf("edges", { smoothing: 60, threshold: 0 }, FLAT_PICTURE),
  "edges, one colour everywhere, soft": onLayer(sceneOf("edges", { soft: true, thickness: 30, threshold: 0 }, FLAT_PICTURE)),
  "edges, larger than the scene": {
    layers: [{ picture: FLAT_PICTURE, scale: 1.7, shaders: [{ type: "edges", thickness: 40 }] }],
  },
  "edges, red on a green that is as bright": sceneOf("edges", THICK, RED_ON_GREEN),
  "edges, more alike than the threshold": sceneOf("edges", { threshold: 0.3 }, DULL_COLOURS),
  "edges, an outline": edges(THICK),
  "edges, an outline, half transparent": edges(THICK, { picture: HALF_TRANSPARENT_PICTURE }),
  "edges, an outline, on the scene": onScene(edges(THICK)),
  "edges, an outline, from a modulator": edges(
    { thickness: 1, signaledFields: { thickness: "modulator.ring_1" } },
    { modulators: [{ type: "ring", name: "ring_1", valueA: 6 }] },
  ),
  "edges, an outline, under a shader on the scene": edges(THICK, {
    shaders: [{ type: "adjustment" }],
  }),
  "edges, an outline, on a colour": edges({
    ...THICK,
    background: "colour",
    backgroundColor: "#0f0f4b",
  }),
  "edges, an outline in the picture's colours": edges({ ...THICK, pictureColors: true }),
  "edges, moving": edges({ thickness: 9 }, { picture: TEST_PICTURE }),
  "edges, moving, moved": edges(
    { thickness: 9 },
    { picture: TEST_PICTURE, panX: 0.5 + 21 / 300, panY: 0.5 - 30 / 200 },
  ),
  "edges without a thickness": sceneOf("edges", { thickness: 0 }),
  "edges without a thickness, over the picture": sceneOf("edges", {
    thickness: -5,
    background: "picture",
  }),
  "edges with a threshold of 0": sceneOf("edges", { threshold: 0 }),
  "edges with a threshold below 0": sceneOf("edges", { threshold: -1 }),
};

const vhs = (
  fields: object,
  { modulators, shaders, moments, time, before = [], ...layer }: any = {},
): SceneRequest => ({
  layers: [
    {
      picture: FLAT_PICTURE,
      scale: 0.5,
      ...layer,
      shaders: [...before, { type: "vhs", ...NEW_TAPE, ...fields }],
    },
  ],
  modulators,
  shaders,
  moments,
  time,
});
export const VHS_PARTS: Record<string, object> = {
  colourBleed: { colourBleed: 1 },
  wobble: { wobble: 1 },
  tracking: { trackingSize: 0.3 },
  noise: { noise: 1 },
  softness: { softness: 1 },
};
const WORN = { colourBleed: 3, wobble: 2, trackingSize: 0.4, noise: 1, softness: 1 };
/** Of the whole scene, so that every row that isn't as before is in the band. */
const band = (trackingSpeed: number, time: number): SceneRequest =>
  vhs({ trackingSize: 0.2, trackingSpeed }, { scale: 1, time });
const vhsScenes: Record<string, SceneRequest> = {
  "vhs, all at 0": sceneOf("vhs", NEW_TAPE),
  "vhs, all below 0": sceneOf("vhs", {
    colourBleed: -1,
    wobble: -1,
    trackingSize: -1,
    trackingSpeed: -1,
    noise: -1,
    softness: -1,
  }),
  ...Object.fromEntries(
    Object.entries(VHS_PARTS).map(([name, fields]) => [
      `vhs, only ${name}`,
      sceneOf("vhs", { ...NEW_TAPE, ...fields }),
    ]),
  ),
  "vhs, greys that bleed": sceneOf("vhs", { ...NEW_TAPE, colourBleed: 2 }, MASK_PICTURE),
  "dull colours": { layers: [{ picture: DULL_COLOURS }] },
  "vhs, dull colours that bleed": sceneOf("vhs", { ...NEW_TAPE, colourBleed: 2 }, DULL_COLOURS),
  "vhs, a layer that bleeds": vhs({ colourBleed: 2 }),
  "vhs, a layer that bleeds, on the scene": onScene(vhs({ colourBleed: 2 })),
  "vhs, a layer that bleeds, half transparent": vhs(
    { colourBleed: 2 },
    { picture: HALF_TRANSPARENT_PICTURE },
  ),
  "vhs, a layer that bleeds, from a modulator": vhs(
    { signaledFields: { colourBleed: "modulator.ring_1" } },
    { modulators: [{ type: "ring", name: "ring_1", valueA: 2 }] },
  ),
  "vhs, a layer that wobbles": vhs({ wobble: 4 }, { time: 3.3 }),
  "vhs, a layer that wobbles, under a shader on the scene": vhs(
    { wobble: 4 },
    { time: 3.3, shaders: [{ type: "adjustment" }] },
  ),
  "vhs, the whole scene, without noise": vhs(
    { colourBleed: 4, wobble: 4, softness: 4 },
    { scale: 1, time: 0.5 },
  ),
  "vhs, worn": vhs(WORN),
  "vhs, worn, moved": vhs(WORN, { panX: 0.5 + 21 / 300, panY: 0.5 - 30 / 200 }),
  "vhs, worn, later": vhs(WORN, { time: 0.5 }),
  "vhs, worn, a little later still": vhs(WORN, { time: 0.52 }),
  "vhs, worn, in the next picture": vhs(WORN, { time: 0.534 }),
  "vhs, worn, later, after other times": vhs(WORN, {
    moments: [{ time: 3 }, { time: 200 }, { time: 15.4 }],
  }),
  "vhs, the band at the start": band(0.5, 0),
  "vhs, the band half a second later": band(0.5, 0.5),
  "vhs, the band half a second later, upwards": band(-0.5, 0.5),
  "vhs, the band stands still": band(0, 7.3),
};

const PLAIN = { spacing: 10, angle: 0, curve: 0, contrast: 1, crossLines: false };
const WHITE = asAddress(paintTwoColours([255, 255, 255], [255, 255, 255]));
const BLACK = asAddress(paintTwoColours([0, 0, 0], [0, 0, 0]));
const engraving = (fields: object, picture = TEST_PICTURE, layer: object = {}): SceneRequest => ({
  layers: [{ picture, ...layer, shaders: [{ type: "engraving", ...fields }] }],
});
/** What a signal can give, for white and black. */
export const ODD_ENGRAVINGS: Record<string, object> = {
  "the defaults": {},
  "the most curve": { curve: 4 },
  "the other way": { curve: -4 },
  "all at 0": { spacing: 0, angle: 0, curve: 0, contrast: 0, crossThreshold: 0 },
  "all below 0": { spacing: -5, angle: -400, curve: -1, contrast: -1, crossThreshold: -1 },
  "far too much": { spacing: 1e6, angle: 1e4, curve: 1e6, contrast: 1e6, crossThreshold: 9 },
};
const engravings: Record<string, SceneRequest> = {
  ...Object.fromEntries(
    Object.entries(ODD_ENGRAVINGS).flatMap(([name, fields]) => [
      [`engraving of white, ${name}`, engraving(fields, WHITE)],
      [`engraving of black, ${name}`, engraving(fields, BLACK)],
      [`engraving, ${name}`, engraving(fields)],
    ]),
  ),
  "engraving of greys": engraving(PLAIN, MASK_PICTURE),
  "engraving of greys, crossed": engraving({ ...PLAIN, crossLines: true, crossThreshold: 0.3 }, MASK_PICTURE),
  "engraving of greys, bent": engraving({ ...PLAIN, curve: 1 }, MASK_PICTURE),
  "engraving of greys, closer than pixels": engraving({ ...PLAIN, spacing: 1 }, MASK_PICTURE),
  "engraving of one grey": engraving(PLAIN, FLAT_GREY),
  "engraving of one grey, upright": engraving({ ...PLAIN, angle: 90 }, FLAT_GREY),
  "engraving of one grey, closer than pixels": engraving({ ...PLAIN, spacing: 0.5 }, FLAT_GREY),
  "engraving of one grey, a high threshold": engraving({ ...PLAIN, crossLines: true, crossThreshold: 0.6 }, FLAT_GREY),
  "engraving of one grey, a low threshold": engraving({ ...PLAIN, crossLines: true, crossThreshold: 0.4 }, FLAT_GREY),
  "engraving of light and dark": engraving(PLAIN, LIGHT_AND_DARK),
  "engraving of light and dark, bent": engraving({ ...PLAIN, curve: 1 }, LIGHT_AND_DARK),
  "engraving of light and dark, bent the other way": engraving({ ...PLAIN, curve: -1 }, LIGHT_AND_DARK),
  "engraving, on white": engraving({ curve: 2 }, FLAT_PICTURE),
  "engraving, on nothing": engraving({ curve: 2, transparent: true }, FLAT_PICTURE),
  "engraving, of a half transparent layer": engraving({ curve: 2 }, HALF_TRANSPARENT_PICTURE, { scale: 0.5 }),
};

/** On a layer of 150 x 100 pixels in the middle. */
const xerox = (fields: object, { time, moments, seed, modulators, ...layer }: any = {}): SceneRequest => ({
  layers: [{ picture: TEST_PICTURE, scale: 0.5, ...layer, shaders: [{ type: "xerox", ...fields }] }],
  time,
  moments,
  seed,
  modulators,
});
const CLEAN = { drag: 0, toner: 0, dirt: 0 };
const NEW_FOUR_TIMES = { newDirt: 4, dirt: 1 };
/** Some are other in each turn, and the brightness must stay. */
export const XEROX_TURNS = [0, 0.25, 0.5, 0.75, 1, 1.25];
const xeroxes: Record<string, SceneRequest> = {
  "xerox, a clean grey copy": sceneOf("xerox", { ...CLEAN, generations: 0 }),
  "xerox, all at 0": sceneOf("xerox", { ...CLEAN, generations: 0, exposure: 0 }),
  "xerox, all below 0": sceneOf("xerox", {
    generations: -3,
    exposure: -1,
    drag: -1,
    toner: -1,
    dirt: -1,
    newDirt: -5,
  }),
  "xerox, copied once": sceneOf("xerox", { ...CLEAN, generations: 1 }, COLOURS),
  "xerox, copied five times": sceneOf("xerox", { ...CLEAN, generations: 5 }, COLOURS),
  "xerox, copied fifteen times": sceneOf("xerox", { ...CLEAN, generations: 15 }, COLOURS),
  "xerox, too dark": sceneOf("xerox", { exposure: 0.2 }),
  "xerox, too light": sceneOf("xerox", { exposure: 0.8 }),
  "xerox, not dragged": xerox({ drag: 0 }),
  "xerox, dragged": xerox({ drag: 1 }),
  "xerox, dragged, moved": xerox({ drag: 1 }, { panX: 0.5 + 21 / 300, panY: 0.5 - 30 / 200 }),
  "xerox, dragged, by a modulator": xerox(
    { signaledFields: { drag: "modulator.ring_1" } },
    { modulators: [{ type: "ring", name: "ring_1", valueA: 1 }] },
  ),
  "xerox, black ink on nothing": xerox({ transparentPaper: true }),
  "xerox, black ink on white": xerox({}),
  "xerox, a white page": sceneOf("xerox", { ...CLEAN, paperColor: "#ffe9c0" }, WHITE_PICTURE),
  "xerox, still, later": xerox({}, { time: 3.3 }),
  "xerox, that begins with another number": xerox({}, { seed: 0.7 }),
  ...Object.fromEntries(
    XEROX_TURNS.map((time) => [
      `xerox, new dirt at ${time}`,
      { ...sceneOf("xerox", NEW_FOUR_TIMES), time },
    ]),
  ),
  "xerox, new dirt a little later": { ...sceneOf("xerox", NEW_FOUR_TIMES), time: 0.45 },
  "xerox, new dirt after other times": {
    ...sceneOf("xerox", NEW_FOUR_TIMES),
    moments: [{ time: 2 }, { time: 80 }, { time: 7.6 }],
  },
};

export const CHECK_SCENES: Record<string, SceneRequest> = {
  ...xeroxes,
  ...engravings,
  ...feedbacks,
  ...timeSlices,
  ...drips,
  ...edgesScenes,
  ...vhsScenes,
  ...datamoshes,
  ...divided,
  ...splits,
  ...Object.fromEntries(
    Object.entries(ANCHORS).map(([name, [fields]]) => [
      `anchor: ${name}`,
      { layers: [{ picture: QUARTERS, ...fields }] },
    ]),
  ),
  "anchor: driven by signals": {
    layers: [
      {
        picture: QUARTERS,
        ...TURNED,
        anchorX: 0.5,
        anchorY: 0.5,
        signaledFields: {
          anchorX: "modulator.none",
          anchorY: "modulator.none",
          angle: "modulator.quarter",
        },
      },
    ],
    modulators: [
      { type: "ring", name: "none" },
      { type: "ring", name: "quarter", valueA: 90 },
    ],
  },
  ...Object.fromEntries(
    Object.entries(USE_A_PLACE).flatMap(([name, scene]) => [
      [`${name}, by its middle`, scene],
      [`${name}, by a corner`, withOtherAnchors(scene)],
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(BEYOND).flatMap(([name, shaders]) => {
      const scene = { layers: [{ picture: TEST_PICTURE }], shaders };
      return [
        [name, scene],
        [`${name} in floats`, { ...scene, floats: true }],
      ];
    }),
  ),
  ...perShader((type) => old(type), "in an old file"),
  "luma_key in an old file": old("luma_key", { threshold: 0.4 }),
  "luma_key with one threshold": sceneOf("luma_key", {
    lowThreshold: 0.4,
    topThreshold: 0.4,
  }),
  file: FILE,
  "file over another": { ...FILE, over: OTHER_FILE },
  "file over another with the same ids": {
    ...FILE,
    over: OTHER_FILE,
    sameIds: true,
  },
  "file over itself before it was changed": {
    ...FILE,
    over: FILE_BEFORE,
    sameIds: true,
  },
  "file over itself": { ...FILE, over: FILE, sameIds: true },
  "file, then changed": { ...FILE, then: MOVED },
  "file over itself before it was changed, then changed": {
    ...FILE,
    over: FILE_BEFORE,
    sameIds: true,
    then: MOVED,
  },

  ...perShader((type) => sceneOf(type, OFF), "off"),
  ...perShader((type) => sceneOf(type, HALF_ON), "half on"),
  ...perShader(
    (type) => sceneOf(type, ALL_OF_ALPHA),
    "with less of the colours than of alpha",
  ),
  ...Object.assign({}, ...AVAILABLE_SHADERS.map((type) => colours(type, type))),
  ...Object.assign(
    {},
    ...Object.entries(OTHER_VALUES).map(([name, [type, fields]]) => ({
      [name]: sceneOf(type, fields),
      ...colours(name, type, fields),
    })),
  ),
  ...Object.assign(
    {},
    ...Object.entries(LUMA_KEYS).map(([name, [lowThreshold, topThreshold, not]]) =>
      lumaKey(name, { lowThreshold, topThreshold, not }),
    ),
  ),
  ...perShader((type) => onLayer(sceneOf(type)), "on a layer"),
  "mask picture": { layers: [{ picture: MASK_PICTURE }] },
  "opaque colours": { layers: [{ picture: COLOURS }] },
  "opaque colours, alpha 2": sceneOf("adjustment", { alpha: 2 }, COLOURS),
  "half transparent colours, alpha 2": sceneOf(
    "adjustment",
    { alpha: 2 },
    HALF_TRANSPARENT_COLOURS,
  ),

  "one colour, small": {
    layers: [{ picture: FLAT_PICTURE, scale: 0.5 }],
  },
  "half transparent colour, small": {
    layers: [{ picture: HALF_TRANSPARENT_PICTURE, scale: 0.5 }],
  },
  ...Object.fromEntries(
    Object.entries(KEEP_ONE_COLOUR).flatMap(([type, fields]) => {
      const onSmall = small(type, fields);
      const half = { ...onSmall.layers[0]!, picture: HALF_TRANSPARENT_PICTURE };
      return [
        [`${type} of one colour`, onSmall],
        [`${type} of a half transparent colour`, { layers: [half] }],
        [
          `${type} of one colour, on the scene`,
          {
            layers: [{ picture: FLAT_PICTURE, scale: 0.5 }],
            shaders: [{ type, ...fields }],
          },
        ],
      ];
    }),
  ),
  ...Object.assign({}, ...AVAILABLE_SHADERS.map(withRoom)),
  ...Object.assign({}, ...Object.keys(GRIDS).map(movedGrids)),
  ...noises,
  ...linesOnBlocks,
  "hlines of 8 and 4": small("hlines", LINES.hlines!),
  "vlines of 8 and 4": small("vlines", LINES.vlines!),
  "crosses that touch each other": small("crosses", {
    gridSize: 8,
    crossSize: 8,
    lineThickness: 4,
  }),
  "bayer_dithering of one colour": small("bayer_dithering", { pixelSize: 37 }),
  "primary_dithering of one colour": small("primary_dithering", {
    pixelSize: 37,
  }),
  ...Object.fromEntries(
    Object.entries(STROKES).map(([name, [scene]]) => [`stroke of ${name}`, scene]),
  ),
  shapes: { layers: [{ picture: SHAPES }] },
  ...Object.fromEntries(
    AROUND_SHAPES.flatMap(([thickness, softness]) => {
      const scene = outerStroke({ thickness, softness });
      const name = `stroke of ${thickness}, softness ${softness}`;
      return [
        [name, scene],
        [`${name}, on the scene`, onScene(scene)],
      ];
    }),
  ),
  "stroke without a thickness": outerStroke({ thickness: 0 }),
  "stroke of what is outside the scene": {
    layers: [
      {
        picture: FLAT_PICTURE,
        ...smallAt(-95, 100, 0.6),
        shaders: [{ type: "outer_stroke", thickness: 30 }],
      },
    ],
  },
  "blur of one colour everywhere": {
    layers: [{ picture: FLAT_PICTURE }],
    shaders: [
      { type: "blur", radius: 10 },
      { type: "outer_stroke", thickness: 12 },
    ],
  },
  ...Object.fromEntries(
    BLUR_RADII.flatMap((radius) => [
      [`blur of radius ${radius}`, blur({ radius })],
      [
        `blur of radius ${radius}, on the scene`,
        {
          layers: [{ picture: FLAT_PICTURE, scale: 0.5 }],
          shaders: [{ type: "blur", radius }],
        },
      ],
      [
        `blur of radius ${radius} of one colour everywhere`,
        { layers: [{ picture: FLAT_PICTURE, shaders: [{ type: "blur", radius }] }] },
      ],
    ]),
  ),
  ...Object.fromEntries(
    BLUR_RADII.flatMap((radius) => [
      [`hsb_blur of radius ${radius}`, hsbBlur(FLAT_PICTURE, radius, { scale: 0.5 })],
      [
        `hsb_blur of radius ${radius}, on the scene`,
        {
          layers: [{ picture: FLAT_PICTURE, scale: 0.5 }],
          shaders: hsbBlur(FLAT_PICTURE, radius).layers[0]!.shaders!,
        },
      ],
      [`hsb_blur of radius ${radius} of one colour everywhere`, hsbBlur(FLAT_PICTURE, radius)],
    ]),
  ),
  "hsb_blur of radius -12": hsbBlur(FLAT_PICTURE, -12, { scale: 0.5 }),
  "hsb_blur, the lightness furthest": hsbBlur(FLAT_PICTURE, 2, { scale: 0.5 }, { lightnessRadius: 25 }),
  "hsb_blur, only the lightness": hsbBlur(FLAT_PICTURE, 0, { scale: 0.5 }, { lightnessRadius: 25 }),
  "hsb_blur of all but the lightness": hsbBlur(FLAT_PICTURE, 25, { scale: 0.5 }, { lightnessRadius: 0 }),
  "hsb_blur of the colours of one": hsbBlur(FLAT_PICTURE, 12, { scale: 0.5 }, { ignoreAlpha: true }),
  "blur of radius 0": sceneOf("blur", { radius: 0 }),
  "blur of radius -12": blur({ radius: -12 }),
  "blur of radius 12, half transparent": blur({ radius: 12 }, HALF_TRANSPARENT_PICTURE),
  "blur of the colours of one": blur({ radius: 12, ignoreAlpha: true }),
  "one colour everywhere": { layers: [{ picture: FLAT_PICTURE }] },
  "hsb_blur of two reds": hsbBlur(TWO_REDS, 20),
  "hsb_blur of red and cyan": hsbBlur(RED_AND_CYAN, 20),
  "hsb_blur of grey and blue": hsbBlur(GREY_AND_BLUE, 20),
  "hsb_blur of nothing around": hsbBlur(TEST_PICTURE, 0),
  "red and cyan": { layers: [{ picture: RED_AND_CYAN }] },
  "pixels in turn": { layers: [{ picture: PIXELS_IN_TURN }] },
  "hnoise of pixels in turn": sceneOf("hnoise", { strength: 1 }, PIXELS_IN_TURN),
  ...palettes,
  ...Object.fromEntries(
    [1, 2, 3, 6].map((levels) => [
      `brightness_posterize with ${levels} levels`,
      sceneOf("brightness_posterize", { levels }),
    ]),
  ),
  "grey and blue": { layers: [{ picture: GREY_AND_BLUE }] },
  "rainbow_halo of red and cyan": rainbowHalo(RED_AND_CYAN, {
    turns: 1,
    glow: 0,
  }),
  "rainbow_halo of red and cyan, more turns": rainbowHalo(RED_AND_CYAN, {
    turns: 4,
    glow: 0,
  }),
  "rainbow_halo of grey and blue": rainbowHalo(GREY_AND_BLUE, { glow: 0 }),
  "rainbow_halo of grey and blue, glowing": rainbowHalo(GREY_AND_BLUE, {
    glow: 1,
  }),
  "rainbow_halo without turns": sceneOf("rainbow_halo", { turns: 0 }),
  "rainbow_halo without a radius": rainbowHalo(RED_AND_CYAN, { radius: 0 }),
  "rainbow_halo shifted all the way": sceneOf("rainbow_halo", { shift: 1 }),
  "rainbow_halo shifted halfway": sceneOf("rainbow_halo", { shift: 0.5 }),
  "rainbow_halo that twists, shifted all the way": sceneOf("rainbow_halo", {
    twist: 180,
    shift: 1,
  }),
  "rainbow_halo that twists, on a layer": onLayer(
    sceneOf("rainbow_halo", { twist: 180 }),
  ),
  ...Object.fromEntries(
    HALO_ARMS.flatMap((arms) =>
      HALO_TWISTS.map((twist) => [
        `rainbow_halo of a disc, ${arms} arms, twist ${twist}`,
        rainbowHalo(DISC, { arms, twist, glow: 0 }),
      ]),
    ),
  ),
  "moire over one colour": moire({}),
  "moire that begins with something else": moire({}, 0.7),
  "moire with a little more detail": moire({ detail: 0.501 }),
  "moire just before the next detail": moire({ detail: 0.5099 }),
  "moire with the next detail": moire({ detail: 0.51 }),
  "moire shifted a little": moire({ shift: 0.02 }),
  "moire shifted halfway": moire({ shift: 0.5 }),
  "moire shifted all the way": moire({ shift: 1 }),
  "moire of strength 0": moire({ strength: 0, softness: 1 }),
  "moire of strength 1": moire({ strength: 1, softness: 1 }),
  "moire, soft": moire({ softness: 1 }),
  "moire moved": moire({ panX: 0.5 + 20 / 300, panY: 0.5 - 10 / 200 }),
  "moire at the corner": moire({ size: 1, panX: 0, panY: 0 }),
  "moire at the corner, large": moire({ size: 4, panX: 0, panY: 0 }),
  ...Object.fromEntries(
    Object.entries(SHADOW_PLACES).map(([name, [, , fields]]) => [
      `drop_shadow that falls ${name}`,
      dropShadow(RECTANGLE, {}, fields),
    ]),
  ),
  "anaglyph of a rectangle": anaglyph(RECTANGLE),
  "anaglyph of a rectangle, with a size below 0": anaglyph(RECTANGLE, {}, -20),
  "anaglyph of a small layer": anaglyph(FLAT_PICTURE, { scale: 0.5 }),
  "anaglyph of a small layer, with a size below 0": anaglyph(
    FLAT_PICTURE,
    { scale: 0.5 },
    -20,
  ),
  "anaglyph of a small layer, on the scene": {
    layers: [SMALL_FLAT],
    shaders: [{ type: "anaglyph", pixelSize: 20 }],
  },
  "anaglyph of a small layer, on the scene, with a size below 0": {
    layers: [SMALL_FLAT],
    shaders: [{ type: "anaglyph", pixelSize: -20 }],
  },
  "anaglyph of a small layer, under a shader on the scene": {
    ...anaglyph(FLAT_PICTURE, { scale: 0.5 }),
    shaders: [{ type: "adjustment" }],
  },
  "anaglyph of a small layer, between other shaders": anaglyph(
    FLAT_PICTURE,
    { scale: 0.5 },
    20,
    [{ type: "outer_glow", size: 30, strength: 0 }],
    [ROOM],
  ),
  "anaglyph of a small layer, from a modulator": {
    layers: [
      {
        ...SMALL_FLAT,
        shaders: [{ type: "anaglyph", signaledFields: { pixelSize: "modulator.ring_1" } }],
      },
    ],
    opened: true,
    modulators: [{ type: "ring", name: "ring_1", valueA: -20 }],
  },
  "anaglyph of a half transparent colour": anaglyph(HALF_TRANSPARENT_PICTURE, {
    scale: 0.5,
  }),
  "anaglyph without a size": anaglyph(TEST_PICTURE, {}, 0),
  ...Object.fromEntries(
    [20, -20].flatMap((size) => [
      [`anaglyph of places, ${size}`, anaglyph(PLACES, {}, size)],
      [
        `anaglyph of places on the scene, ${size}`,
        { layers: [{ picture: PLACES }], shaders: [{ type: "anaglyph", pixelSize: size }] },
      ],
      // Its left 60 pixels are outside, and nothing is on the right.
      [`anaglyph of places, partly outside, ${size}`, anaglyph(PLACES, { panX: 0.3 }, size)],
    ]),
  ),
  "drop_shadow of a small layer": dropShadow(FLAT_PICTURE, { scale: 0.5 }, FAR_SHADOW),
  "drop_shadow of a small layer, on the scene": {
    layers: [SMALL_FLAT],
    shaders: [{ ...SHADOW, ...FAR_SHADOW }],
  },
  "drop_shadow of a small layer, under a shader on the scene": {
    ...dropShadow(FLAT_PICTURE, { scale: 0.5 }, FAR_SHADOW),
    shaders: [{ type: "adjustment" }],
  },
  "drop_shadow of a small layer, moved by a modulator": {
    ...dropShadow(FLAT_PICTURE, { scale: 0.5 }, {
      signaledFields: { distance: "modulator.ring_1" },
    }),
    opened: true,
    modulators: [{ type: "ring", name: "ring_1", valueA: FAR_SHADOW.distance }],
  },
  ...Object.fromEntries(
    [1, 7, 8, 20, 60].map((softness) => [
      `drop_shadow of softness ${softness}`,
      dropShadow(FLAT_PICTURE, { scale: 0.5 }, { distance: 0, softness }),
    ]),
  ),
  "drop_shadow, half as strong": dropShadow(
    RECTANGLE,
    {},
    { angle: 0, distance: 20, strength: 0.5 },
  ),
  "drop_shadow of a half transparent colour": dropShadow(
    HALF_TRANSPARENT_PICTURE,
    { scale: 0.5 },
    { angle: 0, distance: 20 },
  ),
  // The rectangle is from -50 to 50, and its shadow begins outside the scene.
  "drop_shadow of what is partly outside": dropShadow(
    RECTANGLE,
    { panX: 0 },
    { angle: 0, distance: 120 },
  ),
  "drop_shadow of what is partly outside, after another shader": dropShadow(
    RECTANGLE,
    { panX: 0 },
    { angle: 0, distance: 120 },
    [{ type: "adjustment" }],
  ),
  ...Object.assign({}, ...AVAILABLE_SHADERS.map(beyondTheScene)),
  "a small layer on the right": {
    layers: [{ picture: FLAT_PICTURE, ...smallAt(250) }],
  },
  ...WITHOUT_ONION,
  ...Object.fromEntries(
    Object.entries(HIDDEN).flatMap(([name, [scene, same]]) => [
      [`hidden: ${name}`, scene],
      [`the same as hidden: ${name}`, same],
    ]),
  ),
  "onion_skin on a layer that moves": onionSkin([ONION]),
  ...Object.fromEntries(
    Object.entries(SAME_ONIONS).map(([name, scene]) => [
      `onion_skin ${name}`,
      scene,
    ]),
  ),
  "onion_skin that fades": onionSkin([{ ...ONION, falloff: 1 }]),
  "onion_skin in front": onionSkin(
    [{ ...ONION, front: true, tint: "#0000ff", tintStrength: 1 }],
    {
      moments: onionMoments([smallAt(40), smallAt(110), smallAt(250), smallAt(250)]),
    },
  ),
  "onion_skin with a tint": onionSkin([
    { ...ONION, opacity: 1, tint: "#0000ff", tintStrength: 1 },
  ]),
  // At 40 it is half outside, then larger, then gone. The last one is at the top.
  "onion_skin of a layer that leaves the scene": onionSkin([ONION], {
    moments: onionMoments([
      smallAt(0),
      smallAt(150, 100, 0.4),
      smallAt(400),
      smallAt(250, 0),
    ]),
  }),
  "onion_skin of a layer that shrinks to nothing": onionSkin([ONION], {
    moments: onionMoments([
      smallAt(40),
      smallAt(110),
      smallAt(180),
      smallAt(250, 100, 0),
    ]),
  }),
  "onion_skin of a layer outside": onionSkin([ONION], {
    moments: onionMoments([smallAt(40), smallAt(110), smallAt(180), smallAt(400)]),
  }),
  "drop_shadow after onion_skin": onionSkin([
    ONION,
    { ...SHADOW, angle: 90, distance: 50 },
  ]),
  ...strobes,
  ...dualRecolours,
  "strobe, transparent, above another layer": {
    layers: [
      { picture: TEST_PICTURE },
      ...onLayer(sceneOf("strobe", { mode: "transparent" }, FLAT_PICTURE)).layers,
    ],
    time: TIMES.strobe,
  },
  ...slopes,
  "antialias of strength 0": sceneOf("antialias", { strength: 0 }),
  "antialias of strength 0.5": sceneOf("antialias", { strength: 0.5 }),
  "antialias below its threshold": sceneOf(
    "antialias",
    { threshold: 1 },
    SLOPE,
  ),
  ...Object.fromEntries(
    Object.entries(NOTHING_TO_SMOOTH).flatMap(([name, picture]) => [
      [name, { layers: [{ picture }] }],
      [`antialias of ${name}`, sceneOf("antialias", {}, picture)],
    ]),
  ),
  "movement_extraction on a layer that moves": movement(),
  ...Object.fromEntries(
    Object.entries(SAME_MOVEMENTS).map(([name, scene]) => [
      `movement_extraction ${name}`,
      scene,
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(NO_MOVEMENTS).map(([name, scene]) => [
      `movement_extraction, ${name}`,
      scene,
    ]),
  ),
  "movement_extraction on black": movement([{ ...MOVEMENT, rest: "black" }]),
  "movement_extraction, the difference": movement([
    { ...MOVEMENT, show: "difference", rest: "black" },
  ]),
  "movement_extraction of something half transparent": movement(undefined, {
    layers: [
      { picture: HALF_TRANSPARENT_PICTURE, ...smallAt(20), shaders: [{ ...MOVEMENT, threshold: 0.6 }] },
    ],
  }),
  "movement_extraction, it changes more than the threshold": {
    layers: [{ picture: FLAT_PICTURE }],
    shaders: [{ type: "adjustment" }, { type: "movement_extraction" }],
    moments: [1, 1, 1, 0.7].map((brightness, time) => ({ time, shaders: [{ brightness }] })),
  },
  places: { layers: [{ picture: PLACES }] },
  ...Object.fromEntries(
    Object.entries(KALEIDOSCOPES).map(([name, fields]) => [
      `kaleidoscope ${name}`,
      sceneOf("kaleidoscope", fields, PLACES),
    ]),
  ),
  "kaleidoscope, whole": kaleidoscope(COLOURS, { scale: 0.5 }, TURNED_PATTERN),
  "kaleidoscope, half outside": kaleidoscope(
    COLOURS,
    { scale: 0.5, panX: 35 / 300, panY: 10 / 200 },
    TURNED_PATTERN,
  ),
  "kaleidoscope, half outside on the other side": kaleidoscope(
    COLOURS,
    { scale: 0.5, panX: 265 / 300, panY: 190 / 200 },
    TURNED_PATTERN,
  ),
  "kaleidoscope, half outside, after other shaders": kaleidoscope(
    COLOURS,
    { scale: 0.5, panX: 35 / 300, panY: 10 / 200 },
    TURNED_PATTERN,
    [ROOM, { type: "adjustment" }],
  ),
  "kaleidoscope, after room": kaleidoscope(COLOURS, { scale: 0.5 }, TURNED_PATTERN, [ROOM]),
  "kaleidoscope, after a stroke": kaleidoscope(FLAT_PICTURE, { scale: 0.5 }, {}, [
    { type: "outer_stroke", thickness: 12 },
  ]),
  "one colour with a stroke": {
    layers: [
      {
        picture: FLAT_PICTURE,
        scale: 0.5,
        shaders: [{ type: "outer_stroke", thickness: 12 }],
      },
    ],
  },
  ...Object.fromEntries(
    Object.entries(FLAT_LAYERS).flatMap(([name, layer]) => [
      [`one colour, ${name}`, { layers: [{ picture: FLAT_PICTURE, ...layer }] }],
      [
        `kaleidoscope of one colour, ${name}`,
        kaleidoscope(FLAT_PICTURE, layer, TURNED_PATTERN),
      ],
    ]),
  ),
  // 60 pixels wide and 40 high, right of straight up from the middle.
  "kaleidoscope on the scene, small layer": {
    layers: [{ picture: FLAT_PICTURE, ...smallAt(181, 50) }],
    shaders: [{ type: "kaleidoscope", segments: 2 }],
  },
  "kaleidoscope of pixels in turn, further away": sceneOf(
    "kaleidoscope",
    { zoom: 0.5 },
    PIXELS_IN_TURN,
  ),
  ...Object.fromEntries(
    [1, 7, 20, 45].map((size) => [`outer_glow of size ${size}`, outerGlow({ size })]),
  ),
  "outer_glow of size 20, on the scene": {
    layers: [SMALL_FLAT],
    shaders: [{ type: "outer_glow", strength: 1, size: 20 }],
  },
  "outer_glow of size 20, under a shader on the scene": {
    ...outerGlow({ size: 20 }),
    shaders: [{ type: "adjustment" }],
  },
  "outer_glow of strength 0.5": outerGlow({ size: 20, strength: 0.5 }),
  "outer_glow of strength 2": outerGlow({ size: 20, strength: 2 }),
  "outer_glow of strength 4": outerGlow({ size: 20, strength: 4 }),
  "outer_glow without a size": sceneOf("outer_glow", { size: 0 }),
  "outer_glow without strength": sceneOf("outer_glow", { strength: 0 }),
  "outer_glow without a size, half transparent": outerGlow(
    { size: 0 },
    HALF_TRANSPARENT_PICTURE,
  ),
  "outer_glow of a half transparent colour": outerGlow(
    { size: 20 },
    HALF_TRANSPARENT_PICTURE,
  ),
  "halftone of greys": halftone(MASK_PICTURE),
  "halftone of greys, soft": halftone(MASK_PICTURE, {}, { softness: 1 }),
  "halftone of greys, cmyk": halftone(MASK_PICTURE, {}, { mode: "cmyk" }),
  "halftone without a size": halftone(MASK_PICTURE, {}, { size: 0 }),
  // In a grid at 45 degrees, each dot has others 10 pixels across and 10 down from it.
  "halftone of one grey, one colour": halftone(
    FLAT_GREY,
    {},
    { size: 10 * Math.SQRT2 },
  ),
  "halftone of one grey, cmyk": halftone(
    FLAT_GREY,
    {},
    { size: 10 * Math.SQRT2, mode: "cmyk" },
  ),
  "halftone, flat": halftone(FLAT_PICTURE),
  "halftone, small": halftone(FLAT_PICTURE, { scale: 0.5 }),
  "halftone, partly outside": halftone(FLAT_PICTURE, { panX: 0.2, panY: 0.8 }),
  ...Object.fromEntries(
    ["one colour", "cmyk"].flatMap((mode) =>
      [true, false].flatMap((transparent) => {
        const name = `halftone, ${mode}, ${transparent ? "transparent" : "on white"}`;
        const fields = { mode, transparent, color: "#ff0fc3" };
        return [
          [name, halftone(FLAT_PICTURE, {}, fields)],
          [`${name}, half`, halftone(HALF_TRANSPARENT_PICTURE, {}, fields)],
        ];
      }),
    ),
  ),

  ...Object.fromEntries(
    READ_ANOTHER_LAYER.map((type) => [
      `${type}, opened`,
      { ...onLayer(sceneOf(type)), opened: true },
    ]),
  ),
  ...blends,
  ...readBackgrounds,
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
  ...perReader((type) => masked(type, SMALL_BOTH), "of moved layers"),
  ...perReader(
    (type) => ({ ...masked(type), then: SMALL_BOTH }),
    "whose layers move",
  ),
  ...perReader(
    (type) => ({ ...masked(type), then: [{}, SMALL_BOTH[1]!] }),
    "whose other layer moves",
  ),
  ...perReader(
    (type) => masked(type, [{}, SMALL_BOTH[1]!]),
    "of a moved other layer",
  ),
  ...perReader((type) => {
    const scene = masked(type, SMALL_BOTH);
    const [own, other] = scene.layers as [LayerRequest, LayerRequest];
    return {
      layers: [own, { ...other, picture: "" }],
      then: [{}, { picture: other.picture }],
    };
  }, "whose other layer gets its picture later"),
  ...perReader(
    (type) => ({ ...masked(type), then: [{}, "removed"] }),
    "whose other layer is removed",
  ),
  ...perReader((type) => {
    const { layers } = masked(type);
    const own = layers[0]!;
    const shaders = own.shaders!.map((shader) => ({ ...shader, layer: -1 }));
    return { layers: [{ ...own, shaders }] };
  }, "without another layer"),
  ...perReader(
    (type) => ({ ...masked(type), unchosen: "undone" }),
    "whose choice of a layer is undone",
  ),
  ...perReader(
    (type) => ({ ...masked(type), unchosen: "none" }),
    "whose layer is changed to none",
  ),
  ...perReader(
    (type) => ({ ...sceneOf(type), unchosen: "undone" }),
    "on the scene whose choice of a layer is undone",
  ),
  ...perReader(
    (type) => maskedBySmaller(type, OFF),
    "a smaller layer, at dry/wet 0",
  ),
  ...perReader(
    (type) => maskedBySmaller(type, { visible: false }),
    "a smaller layer, switched off",
  ),
  // The layers are updated once more after their pictures are there, which puts them in order.
  "two layers": twoLayers({}, { then: [{}, {}] }),
  "two layers, opened, the lower one loading last": twoLayers(
    { loadsLast: true },
    { opened: true },
  ),
  "two layers, the lower one getting its picture later": twoLayers(
    { picture: "" },
    { then: [{ picture: TEST_PICTURE }, {}] },
  ),
  "two layers, the lower one getting another picture": twoLayers(
    { picture: MASK_PICTURE },
    { then: [{ picture: TEST_PICTURE }, {}] },
  ),
  "two layers, the lower one removed and brought back": twoLayers(
    {},
    { then: ["removed", {}], broughtBack: true },
  ),
  "no picture": { layers: [{ picture: "" }] },
  "another picture before the first one is there": {
    layers: [{ picture: another(FLAT_PICTURE, "replaced") }],
    then: [{ picture: TEST_PICTURE }],
    startsSlowly: true,
  },
  "another picture before the GIF is there": {
    layers: [{ picture: SMALL_GIF }],
    then: [{ picture: TEST_PICTURE }],
    startsSlowly: true,
  },
  "no picture before the first one is there": {
    layers: [{ picture: another(FLAT_PICTURE, "undone") }],
    then: [{ picture: "" }],
    startsSlowly: true,
  },
  "a removed layer before its picture is there": {
    layers: [
      { picture: another(FLAT_PICTURE, "removed") },
      { picture: TEST_PICTURE },
    ],
    then: ["removed", {}],
    startsSlowly: true,
  },
  "another picture before one is there that the next layer has too": {
    layers: [
      { picture: another(FLAT_PICTURE, "shared") },
      { picture: another(FLAT_PICTURE, "shared"), scale: 0.5 },
    ],
    then: [{ picture: TEST_PICTURE }, {}],
    startsSlowly: true,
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
