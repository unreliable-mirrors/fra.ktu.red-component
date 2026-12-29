import { Application, Graphics, Sprite } from "pixi.js";
import { isInstanceOf } from "../../helpers/instances.js";
import { setFilters } from "../../helpers/reach.js";
import { BaseLayer } from "../base_layer.js";
import type { LayerState } from "../ilayer.js";
import {
  AnaglyphShader,
  BnwShader,
  DataStore,
  EventDispatcher,
  MontecarloShader,
  PixelateShader,
  VLinesShader,
  type AnaglyphShaderState,
  type MontecarloShaderState,
  type PixelateShaderState,
  type ShaderLayerState,
  type VLinesShaderState,
} from "../../index.js";
import type { ShaderLayer } from "../shaders/shader_layer.js";
import {
  HLinesShader,
  type HLinesShaderState,
} from "../shaders/hlines/hlines_shader.js";
import {
  ChromaShader,
  type ChromaShaderState,
} from "../shaders/chroma/chroma_shader.js";
import {
  ScrambleShader,
  type ScrambleShaderState,
} from "../shaders/scramble/scramble_shader.js";
import { NegativeShader } from "../shaders/negative/negative_shader.js";
import {
  CrossesShader,
  type CrossesShaderState,
} from "../shaders/crosses/crosses_shader.js";
import {
  RecolourShader,
  type RecolourShaderState,
} from "../shaders/recolour/recolour_shader.js";
import { HNoiseShader } from "../shaders/hnoise/hnoise_shader.js";
import type { HNoiseShaderState } from "../shaders/hnoise/hnoise_shader.js";
import {
  LightSplitShader,
  type LightSplitShaderState,
} from "../shaders/light_split/light_split_shader.js";
import {
  PosterizeShader,
  type PosterizeShaderState,
} from "../shaders/posterize/posterize_shader.js";
import {
  BlurShader,
  type BlurShaderState,
} from "../shaders/blur/blur_shader.js";
import {
  HSBBlurShader,
  type HSBBlurShaderState,
} from "../shaders/hsb_blur/hsb_blur_shader.js";
import {
  HueOffsetShader,
  type HueOffsetShaderState,
} from "../shaders/hue_offset/hue_offset_shader.js";
import {
  HuePosterizeShader,
  type HuePosterizeShaderState,
} from "../shaders/hue_posterize/hue_posterize_shader.js";
import {
  BrightnessPosterizeShader,
  type BrightnessPosterizeShaderState,
} from "../shaders/brightness_posterize/brightness_posterize_shader.js";
import {
  AdjustmentShader,
  type AdjustmentShaderState,
} from "../shaders/adjustment/adjustment_shader.js";
import {
  PaletteRecolourShader,
  type PaletteRecolourShaderState,
} from "../shaders/palette_recolour/palette_recolour_shader.js";
import {
  LumaKeyShader,
  type LumaKeyShaderState,
} from "../shaders/luma_key/luma_key_shader.js";
import {
  MaskToShader,
  type MaskToShaderState,
} from "../shaders/mask_to/mask_to_shader.js";
import {
  MaskFromShader,
  type MaskFromShaderState,
} from "../shaders/mask_from/mask_from_shader.js";
import {
  BayerDitheringShader,
  type BayerDitheringShaderState,
} from "../shaders/bayer_dithering/bayer_dithering_shader.js";
import {
  PrimaryDitheringShader,
  type PrimaryDitheringShaderState,
} from "../shaders/primary_dithering/primary_dithering_shader.js";
import {
  OuterStrokeShader,
  type OuterStrokeShaderState,
} from "../shaders/outer_stroke/outer_stroke_shader.js";
import {
  BichromaticSplitShader,
  type BichromaticSplitShaderState,
} from "../shaders/bichromatic_split/bichromatic_split_shader.js";
import {
  HalftoneShader,
  type HalftoneShaderState,
} from "../shaders/halftone/halftone_shader.js";
import {
  RainbowHaloShader,
  type RainbowHaloShaderState,
} from "../shaders/rainbow_halo/rainbow_halo_shader.js";
import {
  MoireShader,
  type MoireShaderState,
} from "../shaders/moire/moire_shader.js";
import {
  DropShadowShader,
  type DropShadowShaderState,
} from "../shaders/drop_shadow/drop_shadow_shader.js";
import {
  OuterGlowShader,
  type OuterGlowShaderState,
} from "../shaders/outer_glow/outer_glow_shader.js";
import {
  DripShader,
  type DripShaderState,
} from "../shaders/drip/drip_shader.js";
import {
  DatamoshShader,
  type DatamoshShaderState,
} from "../shaders/datamosh/datamosh_shader.js";
import {
  FeedbackShader,
  type FeedbackShaderState,
} from "../shaders/feedback/feedback_shader.js";
import {
  EdgesShader,
  type EdgesShaderState,
} from "../shaders/edges/edges_shader.js";
import {
  EngravingShader,
  type EngravingShaderState,
} from "../shaders/engraving/engraving_shader.js";
import {
  TimeSliceShader,
  type TimeSliceShaderState,
} from "../shaders/time_slice/time_slice_shader.js";
import {
  StrobeShader,
  type StrobeShaderState,
} from "../shaders/strobe/strobe_shader.js";
import {
  MovementExtractionShader,
  type MovementExtractionShaderState,
} from "../shaders/movement_extraction/movement_extraction_shader.js";
import {
  XeroxShader,
  type XeroxShaderState,
} from "../shaders/xerox/xerox_shader.js";
import {
  VhsShader,
  type VhsShaderState,
} from "../shaders/vhs/vhs_shader.js";
import {
  OnionSkinShader,
  type OnionSkinShaderState,
} from "../shaders/onion_skin/onion_skin_shader.js";
import {
  AntialiasShader,
  type AntialiasShaderState,
} from "../shaders/antialias/antialias_shader.js";
import {
  RGBlendShader,
  type RGBlendShaderState,
} from "../shaders/rgblend/rgblend_shader.js";
import {
  DualRecolourShader,
  type DualRecolourShaderState,
} from "../shaders/dual_recolour/dual_recolour_shader.js";
import {
  KaleidoscopeShader,
  type KaleidoscopeShaderState,
} from "../shaders/kaleidoscope/kaleidoscope_shader.js";

/** Too small to be seen. */
const SMALLEST_SCALE = 1e-6;

export type DisplayLayerState = LayerState & {
  shaders: ShaderLayerState[];
  boundingBox: boolean;
};

export abstract class DisplayLayer extends BaseLayer {
  declare _state: DisplayLayerState;
  mainSprite!: Sprite;
  shaders: ShaderLayer[] = [];
  boundingBoxGraphics?: Graphics;

  static getDefaultState(sceneStateId: string): DisplayLayerState {
    return {
      ...BaseLayer.getDefaultState(sceneStateId),
      shaders: [],
      boundingBox: false,
    };
  }

  constructor(sceneStateId: string, state: DisplayLayerState, owner: string) {
    super(sceneStateId, state, owner);
  }

  onStateChange(): void {
    this.repaint();
    this.reshader();
    EventDispatcher.getInstance().dispatchEvent(
      this.sceneStateId + ".layers.!" + this._state.id,
      "frame",
      { state: this._state },
    );
  }

  onSignalChange(): void {
    this.repaint();
    EventDispatcher.getInstance().dispatchEvent(
      this.sceneStateId + ".layers.!" + this._state.id,
      "frame",
      { state: this._state },
    );
  }

  repaint(): void {
    this.innerRepaint();
    // At size 0 PixiJS wouldn't draw the copies either that an Onion Skin left of when it was larger.
    if (this.mainSprite?.filterArea) {
      this.mainSprite.scale.x ||= SMALLEST_SCALE;
      this.mainSprite.scale.y ||= SMALLEST_SCALE;
    }
  }

  reshader(): void {
    for (const shader of this._state.shaders) {
      let layer = this.shaders.find((l) => isInstanceOf(l, shader));
      if (!layer) {
        switch (shader.type) {
          case "pixelate":
            layer = new PixelateShader(
              this.sceneStateId,
              shader as PixelateShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "bnw":
            layer = new BnwShader(
              this.sceneStateId,
              shader as ShaderLayerState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "montecarlo":
            layer = new MontecarloShader(
              this.sceneStateId,
              shader as MontecarloShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "anaglyph":
            layer = new AnaglyphShader(
              this.sceneStateId,
              shader as AnaglyphShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "vlines":
            layer = new VLinesShader(
              this.sceneStateId,
              shader as VLinesShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "hlines":
            layer = new HLinesShader(
              this.sceneStateId,
              shader as HLinesShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "chroma":
            layer = new ChromaShader(
              this.sceneStateId,
              shader as ChromaShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "scramble":
            layer = new ScrambleShader(
              this.sceneStateId,
              shader as ScrambleShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "negative":
            layer = new NegativeShader(
              this.sceneStateId,
              shader as ShaderLayerState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "crosses":
            layer = new CrossesShader(
              this.sceneStateId,
              shader as CrossesShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "recolour":
            layer = new RecolourShader(
              this.sceneStateId,
              shader as RecolourShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "hnoise":
            layer = new HNoiseShader(
              this.sceneStateId,
              shader as HNoiseShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "light_split":
            layer = new LightSplitShader(
              this.sceneStateId,
              shader as LightSplitShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "posterize":
            layer = new PosterizeShader(
              this.sceneStateId,
              shader as PosterizeShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "blur":
            layer = new BlurShader(
              this.sceneStateId,
              shader as BlurShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "hsb_blur":
            layer = new HSBBlurShader(
              this.sceneStateId,
              shader as HSBBlurShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "hue_offset":
            layer = new HueOffsetShader(
              this.sceneStateId,
              shader as HueOffsetShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "hue_posterize":
            layer = new HuePosterizeShader(
              this.sceneStateId,
              shader as HuePosterizeShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "brightness_posterize":
            layer = new BrightnessPosterizeShader(
              this.sceneStateId,
              shader as BrightnessPosterizeShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "adjustment":
            layer = new AdjustmentShader(
              this.sceneStateId,
              shader as AdjustmentShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "palette_recolour":
            layer = new PaletteRecolourShader(
              this.sceneStateId,
              shader as PaletteRecolourShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "luma_key":
            layer = new LumaKeyShader(
              this.sceneStateId,
              shader as LumaKeyShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "mask_to":
            layer = new MaskToShader(
              this.sceneStateId,
              shader as MaskToShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "mask_from":
            layer = new MaskFromShader(
              this.sceneStateId,
              shader as MaskFromShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "bayer_dithering":
            layer = new BayerDitheringShader(
              this.sceneStateId,
              shader as BayerDitheringShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "primary_dithering":
            layer = new PrimaryDitheringShader(
              this.sceneStateId,
              shader as PrimaryDitheringShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "outer_stroke":
            layer = new OuterStrokeShader(
              this.sceneStateId,
              shader as OuterStrokeShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "bichromatic_split":
            layer = new BichromaticSplitShader(
              this.sceneStateId,
              shader as BichromaticSplitShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "halftone":
            layer = new HalftoneShader(
              this.sceneStateId,
              shader as HalftoneShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "rainbow_halo":
            layer = new RainbowHaloShader(
              this.sceneStateId,
              shader as RainbowHaloShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "moire":
            layer = new MoireShader(
              this.sceneStateId,
              shader as MoireShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "drop_shadow":
            layer = new DropShadowShader(
              this.sceneStateId,
              shader as DropShadowShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "onion_skin":
            layer = new OnionSkinShader(
              this.sceneStateId,
              shader as OnionSkinShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "strobe":
            layer = new StrobeShader(
              this.sceneStateId,
              shader as StrobeShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "antialias":
            layer = new AntialiasShader(
              this.sceneStateId,
              shader as AntialiasShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "movement_extraction":
            layer = new MovementExtractionShader(
              this.sceneStateId,
              shader as MovementExtractionShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "rgblend":
            layer = new RGBlendShader(
              this.sceneStateId,
              shader as RGBlendShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "dual_recolour":
            layer = new DualRecolourShader(
              this.sceneStateId,
              shader as DualRecolourShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "kaleidoscope":
            layer = new KaleidoscopeShader(
              this.sceneStateId,
              shader as KaleidoscopeShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "outer_glow":
            layer = new OuterGlowShader(
              this.sceneStateId,
              shader as OuterGlowShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "drip":
            layer = new DripShader(
              this.sceneStateId,
              shader as DripShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "xerox":
            layer = new XeroxShader(
              this.sceneStateId,
              shader as XeroxShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "vhs":
            layer = new VhsShader(
              this.sceneStateId,
              shader as VhsShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "datamosh":
            layer = new DatamoshShader(
              this.sceneStateId,
              shader as DatamoshShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "feedback":
            layer = new FeedbackShader(
              this.sceneStateId,
              shader as FeedbackShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "edges":
            layer = new EdgesShader(
              this.sceneStateId,
              shader as EdgesShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "engraving":
            layer = new EngravingShader(
              this.sceneStateId,
              shader as EngravingShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          case "time_slice":
            layer = new TimeSliceShader(
              this.sceneStateId,
              shader as TimeSliceShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
            break;
          default:
            layer = new PixelateShader(
              this.sceneStateId,
              shader as PixelateShaderState,
              this.sceneStateId + ".layers.!" + this._state.id + ".shaders",
            );
        }
        layer.bind();
        this.shaders.push(layer);
      }
    }

    for (let i = this.shaders.length - 1; i >= 0; i--) {
      const shader = this.shaders[i]!;
      const existsInSceneState = this._state.shaders.some(
        (ls: LayerState) => isInstanceOf(shader, ls),
      );
      if (!existsInSceneState) {
        shader.unbind();
        this.shaders.splice(this.shaders.indexOf(shader), 1);
      }
    }

    this.shaders = this._state.shaders.map((shaderState) => {
      return this.shaders.find((l) => isInstanceOf(l, shaderState));
    }) as ShaderLayer[];

    this.updateFilters();
  }

  /** To be called when a shader was added, removed, moved, hidden or shown. */
  updateFilters(): void {
    if (!this.mainSprite || this.mainSprite.destroyed) {
      return;
    }
    setFilters(this.mainSprite, this.shaders);
  }

  bind(): void {
    this.repaint();
    this.reshader();
  }

  unbind() {
    super.unbind();
    const application = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    if (this.boundingBoxGraphics) {
      application.stage.removeChild(this.boundingBoxGraphics);
      this.boundingBoxGraphics.destroy();
      this.boundingBoxGraphics = undefined;
    }
    application.stage.removeChild(this.mainSprite);
    this.mainSprite.destroy();
    this.mainSprite = undefined as any;
    for (const shader of this.shaders) {
      shader.unbind();
    }
    this.shaders = [];
  }

  abstract innerRepaint(): void;

  tick(time: any, loop: boolean): void {
    super.tick(time, loop);
    for (const shader of this.shaders) {
      shader.tick(time, loop);
    }
    this.updateBoundingBox();
  }

  private updateBoundingBox(): void {
    const application = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    if (
      !this._state.boundingBox ||
      !this.mainSprite ||
      this.mainSprite.destroyed
    ) {
      if (this.boundingBoxGraphics) {
        this.boundingBoxGraphics.visible = false;
      }
      return;
    }
    if (!this.boundingBoxGraphics) {
      this.boundingBoxGraphics = new Graphics();
      application.stage.addChild(this.boundingBoxGraphics);
    }
    const bounds = this.mainSprite.getBounds();
    this.boundingBoxGraphics.clear();
    this.boundingBoxGraphics
      .rect(bounds.x, bounds.y, bounds.width, bounds.height)
      .stroke({ color: 0xff0000, width: 3 });
    this.boundingBoxGraphics.visible = this.mainSprite.visible;
    application.stage.setChildIndex(
      this.boundingBoxGraphics,
      application.stage.children.length - 1,
    );
  }
}
