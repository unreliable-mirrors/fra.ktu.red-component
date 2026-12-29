import {
  type Application,
  Bounds,
  Filter,
  type FilterSystem,
  type Point,
  type RenderSurface,
  Texture,
  TexturePool,
  type TextureSource,
  UniformGroup,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import vertex from "../blurred.vert?raw";
import noise from "../noise.frag?raw";
import { ROUNDING, ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between } from "../shape_behind_shader.js";
import colours from "./colours.frag?raw";
import fragment from "./vhs_shader.frag?raw";

/**
 * Each part is off at 0. At 1 a tape is badly worn, and more goes on. All sizes follow the shorter side of the scene, so
 * that a scene looks the same in every size.
 */
export type VhsShaderState = ShaderLayerState & {
  /** How far the colours smear to the right. At 1 that is 8 % of the shorter side. */
  colourBleed: number;
  /** How far the lines move sideways, in slow waves and small jumps. */
  wobble: number;
  /** How high the torn band is, from 0 to 1, as a part of the height of the layer or the scene. */
  trackingSize: number;
  /** How many times per second the band rolls down through the picture. Below 0 it rolls up, and at 0 it stands still. */
  trackingSpeed: number;
  /** Grain, spots of colour and short white streaks. */
  noise: number;
  /** How much sharpness is lost, sideways only. At 1 it blurs 1 % of the shorter side to each side. */
  softness: number;
};

/** Of the bleed, the wobble, the noise and the softness. */
const MOST = 4;
/** Of the shorter side: what a value of 1 is, or how far it goes at most. */
const BLEED = 0.08;
const SOFTNESS = 0.01;
const WOBBLE = 0.03;
const TEAR = 0.09;
/** The band softens its lines too. */
const TORN_SOFTNESS = 0.004;
/** A tape has about so many lines. */
const LINES = 480;
/** The noise and the lines change so often per second, as a tape has no more pictures. */
const PICTURES = 30;
/** Times are sums of fractions, and one that is a hair too small must not miss its picture. */
const TIME_ROUNDING = 0.001;
/** How many turns the slow waves make per second. */
const WAVES = [0.23, -0.41, 0.9];
/** The band is in the lower half when a scene begins, or stands there. */
const BAND_START = 0.65;
/** It makes the picture larger that is drawn, so there has to be an end. */
const MOST_ROOM = 500;
/** The smear is put together from so many looks. As far as they are apart, the picture can be narrower for it. */
const LOOKS_PER_BLEED = 10;
const MOST_NARROWER = 64;

const bounds = new Bounds();
/** So that the last digits aren't lost in the shader. */
const partOf = (value: number): number => value - Math.floor(value);

export class VhsShader extends ShaderLayer {
  declare _state: VhsShaderState;
  fragment: string = noise + fragment;
  private colours!: { filter: Filter; uniforms: UniformGroup };

  static getDefaultState(sceneStateId: string): VhsShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "vhs",
      name: "vhs_" + getCount(sceneStateId),
      colourBleed: 0.6,
      wobble: 0.5,
      trackingSize: 0.2,
      trackingSpeed: 0.15,
      noise: 0.5,
      softness: 0.4,
    };
  }

  buildShader(): void {
    super.buildShader();
    const uniforms = new UniformGroup({
      uNarrower: { value: 1, type: "f32" },
      uLead: { value: 0, type: "f32" },
      uCopied: { value: [0, 0], type: "vec2<f32>" },
    });
    const filter = Filter.from({
      gl: { vertex, fragment: colours },
      resources: { uniforms },
    });
    this.colours = { filter, uniforms };
    // PixiJS asks for it each time it draws, and only then is the place of the layer up to date.
    Object.defineProperty(this.shader, "padding", {
      get: () => this.getRoom(),
    });
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uColours: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uNarrower: { value: 1, type: "f32" },
      uLead: { value: 0, type: "f32" },
      uCopied: { value: [0, 0], type: "vec2<f32>" },
      uMoment: { value: 0, type: "i32" },
      uWaves: { value: [0, 0, 0], type: "vec3<f32>" },
      uShorter: { value: this.getShorter(), type: "f32" },
      uLine: { value: 1, type: "f32" },
      uBand: { value: [0, 0], type: "vec2<f32>" },
      uBleed: { value: 0, type: "f32" },
      uSoftness: { value: 0, type: "f32" },
      uWobble: { value: 0, type: "f32" },
      uNoise: { value: 0, type: "f32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const { uniforms } = this.uniforms;
    const shorter = this.getShorter();
    uniforms.uShorter = shorter;
    uniforms.uLine = Math.max(1, Math.round(shorter / LINES));
    uniforms.uBleed = this.getAmount("colourBleed") * BLEED * shorter;
    uniforms.uSoftness = this.getAmount("softness") * SOFTNESS * shorter;
    uniforms.uWobble = this.getAmount("wobble");
    uniforms.uNoise = this.getAmount("noise");
  }

  private getAmount(field: "colourBleed" | "wobble" | "noise" | "softness"): number {
    return between(0, this.getFieldValue(field), MOST);
  }

  private getTrackingSize(): number {
    return between(0, this.getFieldValue("trackingSize"), 1);
  }

  private getSceneSize(): { width: number; height: number } {
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    return canvas;
  }

  private getShorter(): number {
    const { width, height } = this.getSceneSize();
    return Math.min(width, height);
  }

  /**
   * How far around the picture is drawn too. What is moved and smeared goes past its sides, and what is beyond the sides of
   * the scene reaches into it. It is never more than there is on either side, so what is as wide as the scene needs none.
   */
  private getRoom(): number {
    const isTorn = this.getTrackingSize() > 0;
    const reach =
      this.getAmount("wobble") * WOBBLE +
      (isTorn ? TEAR : 0) +
      this.getAmount("colourBleed") * BLEED +
      Math.max(this.getAmount("softness") * SOFTNESS, isTorn ? TORN_SOFTNESS : 0);
    if (reach === 0) return 0;
    const { minX, maxX } = this.getBounds(bounds);
    const { width } = this.getSceneSize();
    const most = Math.max(Math.abs(minX), Math.abs(width - maxX)) - ROUNDING;
    return Math.ceil(
      between(0, reach * this.getShorter() + 1, Math.min(most, MOST_ROOM)),
    );
  }

  /** Just before it is drawn, when the time and the place are those of this frame. */
  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    const { uniforms } = this.uniforms;
    const elapsed: number =
      DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".elapsedTime",
      ) || 0;
    const moment = Math.floor((elapsed / 1000) * PICTURES + TIME_ROUNDING);
    const seconds = moment / PICTURES;
    uniforms.uMoment = moment;
    uniforms.uWaves = WAVES.map((turns) => 2 * Math.PI * partOf(turns * seconds));

    // The band comes in as a whole on one side and goes out on the other.
    const { minX, minY, maxX, maxY } = this.getBounds(bounds);
    const all = this.getOwnLayer() ? maxY - minY : this.getSceneSize().height;
    const band = this.getTrackingSize() * all;
    const speed = Number(this.getFieldValue("trackingSpeed")) || 0;
    uniforms.uBand = [partOf(BAND_START + speed * seconds) * (all + band) - band, band];

    const { width } = input.frame;
    const left = Math.floor(minX + ROUNDING);
    const right = Math.ceil(maxX - ROUNDING);
    // Nobody sees that a picture ends at a side of the scene or beyond it, so there its last pixels go on. Elsewhere there is
    // nothing beside it.
    const first = left <= 0 ? left - this.start.x : 0;
    const last =
      right >= this.getSceneSize().width ? right - this.start.x : width;
    uniforms.uCopied = [
      Math.max(first, 0) + 0.5,
      Math.min(last, width) - 0.5,
    ];
  }

  /** The picture, `narrower` times. Give the texture back to the `TexturePool`. */
  private drawColours(
    filterManager: FilterSystem,
    input: Texture,
    narrower: number,
  ): Texture {
    const { uniforms } = this.uniforms;
    const { width, height } = input.frame;
    const { x } = uniforms.uOrigin as Point;
    // Counted from where the picture begins, or it would flicker when that moves.
    const lead = partOf(-x / narrower) * narrower;
    const own = this.colours.uniforms.uniforms;
    own.uNarrower = uniforms.uNarrower = narrower;
    own.uLead = uniforms.uLead = lead;
    own.uCopied = uniforms.uCopied;
    // As in `Blurred`: this works in every version of PixiJS 8.
    const drawn = TexturePool.getSameSizeTexture({
      width: Math.ceil((width + lead) / narrower) + 1,
      height,
      source: { _resolution: 1 },
    } as Texture);
    filterManager.applyFilter(this.colours.filter, input, drawn, true);
    return drawn;
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { uniforms } = this.uniforms;
    const apart = (uniforms.uBleed as number) / LOOKS_PER_BLEED;
    const narrower = Math.min(2 ** Math.floor(Math.log2(Math.max(apart, 1))), MOST_NARROWER);
    if (narrower === 1) {
      uniforms.uNarrower = 1;
      filterManager.applyFilter(this.shader, input, output, clearMode);
      return;
    }
    const texture = this.drawColours(filterManager, input, narrower);
    this.shader.resources.uColours = texture.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uColours = Texture.EMPTY.source;
    TexturePool.returnTexture(texture);
  }

  unbind(): void {
    super.unbind();
    this.colours.filter.destroy();
  }
}
