import type { Application } from "pixi.js";
import { isInstanceOf } from "../helpers/instances.js";
import { setFilters } from "../helpers/reach.js";
import { countRoomAroundLayers } from "../helpers/room.js";
import { DataStore } from "../ktu/ui/core/data_store.js";
import { EventDispatcher } from "../ktu/ui/core/event_dispatcher.js";
import type { LayerState } from "../layers/ilayer.js";
import {
  PixelateShader,
  type PixelateShaderState,
} from "../layers/shaders/pixelate/pixelate_shader.js";
import type {
  ShaderLayer,
  ShaderLayerState,
} from "../layers/shaders/shader_layer.js";
import type { SceneState } from "../types/red_scene_state.js";
import { BnwShader } from "../layers/shaders/bnw/bnw_shader.js";
import {
  AnaglyphShader,
  MontecarloShader,
  VLinesShader,
  type AnaglyphShaderState,
  type MontecarloShaderState,
  type VLinesShaderState,
} from "../index.js";
import {
  HLinesShader,
  type HLinesShaderState,
} from "../layers/shaders/hlines/hlines_shader.js";
import {
  ChromaShader,
  type ChromaShaderState,
} from "../layers/shaders/chroma/chroma_shader.js";
import {
  ScrambleShader,
  type ScrambleShaderState,
} from "../layers/shaders/scramble/scramble_shader.js";
import { NegativeShader } from "../layers/shaders/negative/negative_shader.js";
import {
  CrossesShader,
  type CrossesShaderState,
} from "../layers/shaders/crosses/crosses_shader.js";
import {
  RecolourShader,
  type RecolourShaderState,
} from "../layers/shaders/recolour/recolour_shader.js";
import {
  HNoiseShader,
  type HNoiseShaderState,
} from "../layers/shaders/hnoise/hnoise_shader.js";
import {
  LightSplitShader,
  type LightSplitShaderState,
} from "../layers/shaders/light_split/light_split_shader.js";
import {
  PosterizeShader,
  type PosterizeShaderState,
} from "../layers/shaders/posterize/posterize_shader.js";
import {
  BlurShader,
  type BlurShaderState,
} from "../layers/shaders/blur/blur_shader.js";
import {
  HSBBlurShader,
  type HSBBlurShaderState,
} from "../layers/shaders/hsb_blur/hsb_blur_shader.js";
import {
  HueOffsetShader,
  type HueOffsetShaderState,
} from "../layers/shaders/hue_offset/hue_offset_shader.js";
import {
  HuePosterizeShader,
  type HuePosterizeShaderState,
} from "../layers/shaders/hue_posterize/hue_posterize_shader.js";
import {
  BrightnessPosterizeShader,
  type BrightnessPosterizeShaderState,
} from "../layers/shaders/brightness_posterize/brightness_posterize_shader.js";
import {
  AdjustmentShader,
  type AdjustmentShaderState,
} from "../layers/shaders/adjustment/adjustment_shader.js";
import {
  PaletteRecolourShader,
  type PaletteRecolourShaderState,
} from "../layers/shaders/palette_recolour/palette_recolour_shader.js";
import {
  LumaKeyShader,
  type LumaKeyShaderState,
} from "../layers/shaders/luma_key/luma_key_shader.js";
import {
  MaskToShader,
  type MaskToShaderState,
} from "../layers/shaders/mask_to/mask_to_shader.js";
import {
  MaskFromShader,
  type MaskFromShaderState,
} from "../layers/shaders/mask_from/mask_from_shader.js";
import {
  BayerDitheringShader,
  type BayerDitheringShaderState,
} from "../layers/shaders/bayer_dithering/bayer_dithering_shader.js";
import {
  PrimaryDitheringShader,
  type PrimaryDitheringShaderState,
} from "../layers/shaders/primary_dithering/primary_dithering_shader.js";
import {
  OuterStrokeShader,
  type OuterStrokeShaderState,
} from "../layers/shaders/outer_stroke/outer_stroke_shader.js";
import {
  BichromaticSplitShader,
  type BichromaticSplitShaderState,
} from "../layers/shaders/bichromatic_split/bichromatic_split_shader.js";
import {
  HalftoneShader,
  type HalftoneShaderState,
} from "../layers/shaders/halftone/halftone_shader.js";
import {
  RainbowHaloShader,
  type RainbowHaloShaderState,
} from "../layers/shaders/rainbow_halo/rainbow_halo_shader.js";
import {
  MoireShader,
  type MoireShaderState,
} from "../layers/shaders/moire/moire_shader.js";
import {
  DropShadowShader,
  type DropShadowShaderState,
} from "../layers/shaders/drop_shadow/drop_shadow_shader.js";
import {
  StrobeShader,
  type StrobeShaderState,
} from "../layers/shaders/strobe/strobe_shader.js";
import {
  MovementExtractionShader,
  type MovementExtractionShaderState,
} from "../layers/shaders/movement_extraction/movement_extraction_shader.js";
import {
  XeroxShader,
  type XeroxShaderState,
} from "../layers/shaders/xerox/xerox_shader.js";
import {
  VhsShader,
  type VhsShaderState,
} from "../layers/shaders/vhs/vhs_shader.js";
import {
  OnionSkinShader,
  type OnionSkinShaderState,
} from "../layers/shaders/onion_skin/onion_skin_shader.js";
import {
  AntialiasShader,
  type AntialiasShaderState,
} from "../layers/shaders/antialias/antialias_shader.js";
import {
  RGBlendShader,
  type RGBlendShaderState,
} from "../layers/shaders/rgblend/rgblend_shader.js";
import {
  DualRecolourShader,
  type DualRecolourShaderState,
} from "../layers/shaders/dual_recolour/dual_recolour_shader.js";
import {
  KaleidoscopeShader,
  type KaleidoscopeShaderState,
} from "../layers/shaders/kaleidoscope/kaleidoscope_shader.js";
import {
  OuterGlowShader,
  type OuterGlowShaderState,
} from "../layers/shaders/outer_glow/outer_glow_shader.js";
import {
  DripShader,
  type DripShaderState,
} from "../layers/shaders/drip/drip_shader.js";
import {
  DatamoshShader,
  type DatamoshShaderState,
} from "../layers/shaders/datamosh/datamosh_shader.js";
import {
  FeedbackShader,
  type FeedbackShaderState,
} from "../layers/shaders/feedback/feedback_shader.js";
import {
  EdgesShader,
  type EdgesShaderState,
} from "../layers/shaders/edges/edges_shader.js";
import {
  EngravingShader,
  type EngravingShaderState,
} from "../layers/shaders/engraving/engraving_shader.js";
import {
  TimeSliceShader,
  type TimeSliceShaderState,
} from "../layers/shaders/time_slice/time_slice_shader.js";

export const subscribeToShaderUpdates = (sceneStateId: string) => {
  DataStore.getInstance().setStore(
    "instances." + sceneStateId + ".shaders",
    [],
  );
  const application = DataStore.getInstance().getStore(
    "application",
  ) as Application;
  application.ticker.add((time) => {
    const shaders: ShaderLayer[] = DataStore.getInstance().getStore(
      "instances." + sceneStateId + ".shaders",
    );
    for (const shader of shaders) {
      shader.tick(time, false);
    }
  });

  EventDispatcher.getInstance().addEventListener(
    sceneStateId + ".shaders",
    "update",
    () => {
      const application = DataStore.getInstance().getStore(
        "application",
      ) as Application;
      const sceneState = DataStore.getInstance().getStore(
        sceneStateId,
      ) as SceneState;
      let shaders = DataStore.getInstance().getStore(
        "instances." + sceneStateId + ".shaders",
      ) as ShaderLayer[];
      for (const shader of sceneState.shaders) {
        let shaderInstance = shaders.find((l) => isInstanceOf(l, shader));
        if (!shaderInstance) {
          switch (shader.type) {
            case "pixelate":
              shaderInstance = new PixelateShader(
                sceneStateId,
                shader as PixelateShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "bnw":
              shaderInstance = new BnwShader(
                sceneStateId,
                shader as ShaderLayerState,
                sceneStateId + ".shaders",
              );
              break;
            case "montecarlo":
              shaderInstance = new MontecarloShader(
                sceneStateId,
                shader as MontecarloShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "anaglyph":
              shaderInstance = new AnaglyphShader(
                sceneStateId,
                shader as AnaglyphShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "vlines":
              shaderInstance = new VLinesShader(
                sceneStateId,
                shader as VLinesShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "hlines":
              shaderInstance = new HLinesShader(
                sceneStateId,
                shader as HLinesShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "chroma":
              shaderInstance = new ChromaShader(
                sceneStateId,
                shader as ChromaShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "scramble":
              shaderInstance = new ScrambleShader(
                sceneStateId,
                shader as ScrambleShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "negative":
              shaderInstance = new NegativeShader(
                sceneStateId,
                shader as ShaderLayerState,
                sceneStateId + ".shaders",
              );
              break;
            case "crosses":
              shaderInstance = new CrossesShader(
                sceneStateId,
                shader as CrossesShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "recolour":
              shaderInstance = new RecolourShader(
                sceneStateId,
                shader as RecolourShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "hnoise":
              shaderInstance = new HNoiseShader(
                sceneStateId,
                shader as HNoiseShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "light_split":
              shaderInstance = new LightSplitShader(
                sceneStateId,
                shader as LightSplitShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "posterize":
              shaderInstance = new PosterizeShader(
                sceneStateId,
                shader as PosterizeShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "blur":
              shaderInstance = new BlurShader(
                sceneStateId,
                shader as BlurShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "hsb_blur":
              shaderInstance = new HSBBlurShader(
                sceneStateId,
                shader as HSBBlurShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "hue_offset":
              shaderInstance = new HueOffsetShader(
                sceneStateId,
                shader as HueOffsetShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "hue_posterize":
              shaderInstance = new HuePosterizeShader(
                sceneStateId,
                shader as HuePosterizeShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "brightness_posterize":
              shaderInstance = new BrightnessPosterizeShader(
                sceneStateId,
                shader as BrightnessPosterizeShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "adjustment":
              shaderInstance = new AdjustmentShader(
                sceneStateId,
                shader as AdjustmentShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "palette_recolour":
              shaderInstance = new PaletteRecolourShader(
                sceneStateId,
                shader as PaletteRecolourShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "luma_key":
              shaderInstance = new LumaKeyShader(
                sceneStateId,
                shader as LumaKeyShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "mask_to":
              shaderInstance = new MaskToShader(
                sceneStateId,
                shader as MaskToShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "mask_from":
              shaderInstance = new MaskFromShader(
                sceneStateId,
                shader as MaskFromShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "bayer_dithering":
              shaderInstance = new BayerDitheringShader(
                sceneStateId,
                shader as BayerDitheringShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "primary_dithering":
              shaderInstance = new PrimaryDitheringShader(
                sceneStateId,
                shader as PrimaryDitheringShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "outer_stroke":
              shaderInstance = new OuterStrokeShader(
                sceneStateId,
                shader as OuterStrokeShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "bichromatic_split":
              shaderInstance = new BichromaticSplitShader(
                sceneStateId,
                shader as BichromaticSplitShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "halftone":
              shaderInstance = new HalftoneShader(
                sceneStateId,
                shader as HalftoneShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "rainbow_halo":
              shaderInstance = new RainbowHaloShader(
                sceneStateId,
                shader as RainbowHaloShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "moire":
              shaderInstance = new MoireShader(
                sceneStateId,
                shader as MoireShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "drop_shadow":
              shaderInstance = new DropShadowShader(
                sceneStateId,
                shader as DropShadowShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "onion_skin":
              shaderInstance = new OnionSkinShader(
                sceneStateId,
                shader as OnionSkinShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "strobe":
              shaderInstance = new StrobeShader(
                sceneStateId,
                shader as StrobeShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "antialias":
              shaderInstance = new AntialiasShader(
                sceneStateId,
                shader as AntialiasShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "movement_extraction":
              shaderInstance = new MovementExtractionShader(
                sceneStateId,
                shader as MovementExtractionShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "rgblend":
              shaderInstance = new RGBlendShader(
                sceneStateId,
                shader as RGBlendShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "dual_recolour":
              shaderInstance = new DualRecolourShader(
                sceneStateId,
                shader as DualRecolourShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "kaleidoscope":
              shaderInstance = new KaleidoscopeShader(
                sceneStateId,
                shader as KaleidoscopeShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "outer_glow":
              shaderInstance = new OuterGlowShader(
                sceneStateId,
                shader as OuterGlowShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "drip":
              shaderInstance = new DripShader(
                sceneStateId,
                shader as DripShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "xerox":
              shaderInstance = new XeroxShader(
                sceneStateId,
                shader as XeroxShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "vhs":
              shaderInstance = new VhsShader(
                sceneStateId,
                shader as VhsShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "datamosh":
              shaderInstance = new DatamoshShader(
                sceneStateId,
                shader as DatamoshShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "feedback":
              shaderInstance = new FeedbackShader(
                sceneStateId,
                shader as FeedbackShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "edges":
              shaderInstance = new EdgesShader(
                sceneStateId,
                shader as EdgesShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "engraving":
              shaderInstance = new EngravingShader(
                sceneStateId,
                shader as EngravingShaderState,
                sceneStateId + ".shaders",
              );
              break;
            case "time_slice":
              shaderInstance = new TimeSliceShader(
                sceneStateId,
                shader as TimeSliceShaderState,
                sceneStateId + ".shaders",
              );
              break;
            default:
              shaderInstance = new PixelateShader(
                sceneStateId,
                shader as PixelateShaderState,
                sceneStateId + ".shaders",
              );
          }
          shaderInstance.bind();
          shaders.push(shaderInstance);
          DataStore.getInstance().touch(
            "instances." + sceneStateId + ".shaders",
          );
        }
      }

      for (let i = shaders.length - 1; i >= 0; i--) {
        const shaderInstance = shaders[i]!;
        const existsInSceneState = sceneState.shaders.some(
          (ls: LayerState) => isInstanceOf(shaderInstance, ls),
        );
        if (!existsInSceneState) {
          shaderInstance.unbind();
          shaders.splice(shaders.indexOf(shaderInstance), 1);
          DataStore.getInstance().touch(
            "instances." + sceneStateId + ".shaders",
          );
        }
      }

      shaders = sceneState.shaders.map((shaderState) => {
        return shaders.find((l) => isInstanceOf(l, shaderState));
      }) as ShaderLayer[];

      DataStore.getInstance().setStore(
        "instances." + sceneStateId + ".shaders",
        shaders,
      );

      countRoomAroundLayers(application.stage);
      setFilters(application.stage, shaders);
    },
  );
};
