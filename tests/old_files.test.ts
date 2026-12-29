import { describe, expect, test } from "bun:test";
import * as library from "../dist/index.js";
import {
  AVAILABLE_LAYERS,
  AVAILABLE_MODULATORS,
  AVAILABLE_SHADERS,
} from "../dist/index.js";
import { completeScene } from "../dist/helpers/old_files.js";
import { newScene } from "./support/scene.ts";

const LAYER = "id type name visible";
const SHADER = `${LAYER} redDryWet greenDryWet blueDryWet`;
const MODULATOR = `${LAYER} running factor offset`;
const PICTURE = `${LAYER} panX panY scale vFlip hFlip`;
const THRESHOLDS = "lowThreshold topThreshold inverse";

/** The fields that each type had on its first day. These never change, as there can be files from then. */
const FIRST_FIELDS: Record<string, string> = {
  background: `${LAYER} color`,
  video: `${PICTURE} imageHash timeFrom timeLength speed`,
  camera: PICTURE,

  adjustment: `${SHADER} gamma contrast saturation brightness red green blue alpha`,
  anaglyph: `${SHADER} pixelSize`,
  bayer_dithering: `${SHADER} matrixSize levels`,
  bichromatic_split: `${SHADER} lowColor highColor threshold`,
  blur: `${SHADER} radius ignoreAlpha`,
  bnw: SHADER,
  brightness_posterize: `${SHADER} levels`,
  chroma: `${SHADER} color threshold not`,
  crosses: `${SHADER} gridSize crossSize lineThickness variableCrossSize`,
  halftone: `${SHADER} size angle softness mode color transparent`,
  rainbow_halo: `${SHADER} radius turns shift arms twist glow`,
  antialias: `${SHADER} strength threshold`,
  kaleidoscope: `${SHADER} segments angle zoom panX panY`,
  moire: `${SHADER} detail shift size strength softness panX panY mode color`,
  drop_shadow: `${SHADER} angle distance softness strength color`,
  onion_skin: `${SHADER} copies spacing opacity falloff tint tintStrength front`,
  strobe: `${SHADER} speed flash mode color`,
  movement_extraction: `${SHADER} delay threshold softness strength show color rest restColor`,
  rgblend: `${SHADER} redMode greenMode blueMode`,
  dual_recolour: `${SHADER} fromColor1 toColor1 threshold1 fromColor2 toColor2 threshold2 softness onlyHue onlySaturation onlyLightness`,
  outer_glow: `${SHADER} size strength color`,
  drip: `${SHADER} threshold length columnWidth unevenness angle meltDark`,
  vhs: `${SHADER} colourBleed wobble trackingSize trackingSpeed noise softness`,
  datamosh: `${SHADER} blockSize strength healing threshold`,
  engraving: `${SHADER} spacing angle curve contrast crossLines crossThreshold color pictureColors paperColor transparent`,
  feedback: `${SHADER} zoom turn shiftX shiftY panX panY amount hueShift front through`,
  edges: `${SHADER} threshold smoothing thickness color pictureColors background backgroundColor soft`,
  time_slice: `${SHADER} length angle sliceSize delayBy`,
  xerox: `${SHADER} generations exposure drag toner dirt paperColor inkColor transparentPaper newDirt`,
  hlines: `${SHADER} distance thickness`,
  hnoise: `${SHADER} noiseSize lineThickness strength negative`,
  hsb_blur: `${SHADER} hueRadius saturationRadius lightnessRadius ignoreAlpha`,
  hue_offset: `${SHADER} offset`,
  hue_posterize: `${SHADER} levels offset`,
  light_split: `${SHADER} threshold power darken lighten inverse`,
  luma_key: `${SHADER} threshold not`,
  mask_from: `${SHADER} ${THRESHOLDS}`,
  mask_to: `${SHADER} ${THRESHOLDS}`,
  montecarlo: `${SHADER} strength`,
  negative: SHADER,
  outer_stroke: `${SHADER} color thickness softness alphaThreshold`,
  palette_recolour: `${SHADER} color1 color2 color3 color4 color5 onlyHue onlySaturation onlyLightness`,
  pixelate: `${SHADER} pixelSize`,
  posterize: `${SHADER} levels`,
  primary_dithering: `${SHADER} matrixSize pixelSize`,
  recolour: `${SHADER} fromColor toColor threshold not onlyHue onlySaturation onlyLightness`,
  scramble: `${SHADER} range`,
  vlines: `${SHADER} distance thickness`,

  compressor: `${MODULATOR} signal cutoff highCompress highValue lowCompress lowValue dryWet`,
  lfo: `${MODULATOR} hz phase`,
  random: `${MODULATOR} hz salt`,
  ring: `${MODULATOR} valueA valueB aFactor bFactor operation`,
};

const defaultsOf = (type: string): any => {
  for (const exported of Object.values(library) as any[]) {
    const state = exported?.getDefaultState?.("defaults");
    if (state?.type === type) return state;
  }
  throw new Error(`No exported class has the default values of ${type}`);
};

const onFirstDay = (type: string): any => {
  const defaults = { threshold: 0.5, ...defaultsOf(type) };
  return Object.fromEntries(
    FIRST_FIELDS[type]!.split(" ").map((field) => [field, defaults[field]]),
  );
};

const LISTS = {
  layers: AVAILABLE_LAYERS,
  shaders: AVAILABLE_SHADERS,
  modulators: AVAILABLE_MODULATORS,
};

describe("a file from the first day of", () => {
  for (const [list, types] of Object.entries(LISTS)) {
    for (const type of types) {
      test(`${type} gets every field that was added since`, () => {
        const old = onFirstDay(type);
        const before = structuredClone(old);
        const scene: any = { [list]: [old] };
        completeScene(scene);
        expect(scene[list][0]).toMatchObject(before);
        // One that is missing here was added without saying in old_files.ts what files without it look like.
        expect(Object.keys(scene[list][0])).toEqual(
          expect.arrayContaining(Object.keys(defaultsOf(type))),
        );
      });
    }
  }
});

test("a shader on a layer gets them too", () => {
  const scene: any = {
    layers: [{ ...onFirstDay("video"), shaders: [onFirstDay("posterize")] }],
  };
  completeScene(scene);
  expect(scene.layers[0]).toMatchObject({
    rotation: 0,
    fillCanvas: false,
    anchorX: 0.5,
    anchorY: 0.5,
    angle: 0,
  });
  expect(scene.layers[0].shaders[0]).toMatchObject({
    threshold: 0.5,
    alphaDryWet: 1,
    signaledFields: {},
  });
});

test("Luma Key with its one threshold cuts where it did", () => {
  const key = { ...onFirstDay("luma_key"), threshold: 0.2 };
  const followed = {
    ...onFirstDay("luma_key"),
    signaledFields: { threshold: "scene.mouseX" },
  };
  completeScene({ shaders: [key, followed] } as any);
  expect(key).toMatchObject({ lowThreshold: 0.2, topThreshold: 0.2 });
  expect(followed.signaledFields).toMatchObject({
    lowThreshold: "scene.mouseX",
    topThreshold: "scene.mouseX",
  });
});

describe("Bichromatic Split", () => {
  const uniforms = (fields: object) => {
    const { uSteps, uFlatColors } = new library.BichromaticSplitShader(
      "scene",
      { ...onFirstDay("bichromatic_split"), signaledFields: {}, ...fields },
      "scene.shaders",
    ).setupUniformValues();
    return [uSteps!.value, uFlatColors!.value];
  };

  test("without its later fields is as before, also where nothing adds them", () => {
    expect(uniforms({})).toEqual([0, 0]);
  });

  test("has a whole number of steps, whatever it is given", () => {
    for (const [steps, used] of [
      [-3, 0],
      [0.4, 0],
      [2.4, 2],
      [2.6, 3],
      [256, 256],
      [1e300, 256],
      [Infinity, 256],
      [-Infinity, 0],
      [NaN, 0],
      [null, 0],
    ]) {
      expect(uniforms({ steps })).toEqual([used!, 0]);
    }
  });
});

test("nothing that is there is changed", () => {
  const all = (types: readonly string[]) => types.map(defaultsOf);
  const scene: any = {
    ...newScene().store.getStore("scene"),
    layers: all(AVAILABLE_LAYERS),
    shaders: all(AVAILABLE_SHADERS),
    modulators: all(AVAILABLE_MODULATORS),
  };
  scene.layers[1].rotation = 2;
  scene.shaders.find((shader: any) => shader.type === "posterize").threshold = 0;
  const before = structuredClone(scene);
  completeScene(scene);
  expect(scene).toEqual(before);
});
