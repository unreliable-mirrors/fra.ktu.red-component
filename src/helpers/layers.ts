export type LayerType = "background" | "video" | "camera";
export type ShaderType =
  | "pixelate"
  | "adjustment"
  | "blur"
  | "hsb_blur"
  | "hue_offset"
  | "hue_posterize"
  | "brightness_posterize"
  | "palette_recolour"
  | "bnw"
  | "montecarlo"
  | "anaglyph"
  | "vlines"
  | "hlines"
  | "chroma"
  | "scramble"
  | "negative"
  | "crosses"
  | "recolour"
  | "hnoise"
  | "light_split"
  | "posterize"
  | "luma_key"
  | "mask_to"
  | "mask_from"
  | "bayer_dithering"
  | "primary_dithering"
  | "outer_stroke"
  | "bichromatic_split"
  | "halftone"
  | "rainbow_halo"
  | "moire"
  | "drop_shadow"
  | "onion_skin"
  | "strobe"
  | "antialias"
  | "movement_extraction"
  | "rgblend"
  | "dual_recolour"
  | "kaleidoscope"
  | "outer_glow"
  | "drip"
  | "vhs"
  | "datamosh"
  | "feedback"
  | "edges"
  | "xerox"
  | "engraving"
  | "time_slice";
export type ModulatorType = "lfo" | "random" | "ring" | "compressor";

export const AVAILABLE_LAYERS: LayerType[] = ["background", "video", "camera"];
export const AVAILABLE_SHADERS: ShaderType[] = [
  "pixelate",
  "adjustment",
  "blur",
  "hsb_blur",
  "hue_offset",
  "hue_posterize",
  "brightness_posterize",
  "palette_recolour",
  "bnw",
  "montecarlo",
  "anaglyph",
  "vlines",
  "hlines",
  "chroma",
  "scramble",
  "negative",
  "crosses",
  "recolour",
  "hnoise",
  "light_split",
  "posterize",
  "luma_key",
  "mask_to",
  "mask_from",
  "bayer_dithering",
  "primary_dithering",
  "outer_stroke",
  "bichromatic_split",
  "halftone",
  "rainbow_halo",
  "moire",
  "drop_shadow",
  "onion_skin",
  "strobe",
  "antialias",
  "movement_extraction",
  "rgblend",
  "dual_recolour",
  "kaleidoscope",
  "outer_glow",
  "drip",
  "vhs",
  "datamosh",
  "feedback",
  "edges",
  "xerox",
  "engraving",
  "time_slice",
];
export const AVAILABLE_MODULATORS: ModulatorType[] = [
  "lfo",
  "random",
  "ring",
  "compressor",
];

export const CATEGORIZED_SHADERS: Record<string, ShaderType[]> = {
  color: [
    "bnw",
    "negative",
    "recolour",
    "dual_recolour",
    "light_split",
    "posterize",
    "hue_offset",
    "hue_posterize",
    "brightness_posterize",
    "palette_recolour",
    "adjustment",
    "bichromatic_split",
    "rgblend",
  ],
  distortion: ["montecarlo", "pixelate", "scramble", "blur", "hsb_blur", "antialias", "kaleidoscope", "drip", "datamosh", "feedback", "time_slice"],
  stylize: [
    "anaglyph",
    "crosses",
    "hlines",
    "hnoise",
    "vlines",
    "bayer_dithering",
    "primary_dithering",
    "outer_stroke",
    "drop_shadow",
    "outer_glow",
    "halftone",
    "rainbow_halo",
    "moire",
    "onion_skin",
    "strobe",
    "vhs",
    "edges",
    "xerox",
    "engraving",
  ],
  keying: ["chroma", "luma_key", "movement_extraction", "mask_to", "mask_from"],
};
