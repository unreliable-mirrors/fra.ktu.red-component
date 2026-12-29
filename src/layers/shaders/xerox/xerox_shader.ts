import {
  type Application,
  Color,
  type FilterSystem,
  type Point,
  type RenderSurface,
  Texture,
  TexturePool,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import { BlurringShader } from "../blurring_shader.js";
import noise from "../noise.frag?raw";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between } from "../shape_behind_shader.js";
import smooth from "../smooth.frag?raw";
import fragment from "./xerox_shader.frag?raw";

/** All sizes follow the shorter side of the scene, so that a scene looks the same in every size. */
export type XeroxShaderState = ShaderLayerState & {
  /** How many times it was copied, from 0, a clean grey copy, to 20. In between, such as 2.5, works too. */
  generations: number;
  /** How much burns out to white: at 0 almost everything is black, and at 1 almost everything white. */
  exposure: number;
  /** How much the paper was moved during the scan: at 0 not at all, at 1 it tears everywhere, and up to 2 it bends more. */
  drag: number;
  /** How uneven the blacks are. At 0 the cartridge is full, and at 1 it is almost empty. */
  toner: number;
  /** Specks, dust, hairs and lines. They build up with the generations. */
  dirt: number;
  paperColor: string;
  inkColor: string;
  /** There is only the ink. */
  transparentPaper: boolean;
  /** How many times per second the specks, the fine streaks and the grain are others. At 0 they stay. */
  newDirt: number;
};

const MOST_GENERATIONS = 20;
const MOST_DRAG = 2;
const MOST_DIRT = 4;
const MOST_PER_SECOND = 60;
/** What is dark or light is so beside what is this far around it, as a part of the shorter side. */
const AROUND = 0.07;
/** In pixels. `Blurred` can't draw a narrower one for `smooth.frag`. */
const LEAST_AROUND = 5;
/** Times are sums of fractions, and one that is a hair too small must not miss its turn. */
const TIME_ROUNDING = 0.001;

export class XeroxShader extends BlurringShader {
  declare _state: XeroxShaderState;
  fragment: string = noise + smooth + fragment;

  static getDefaultState(sceneStateId: string): XeroxShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "xerox",
      name: "xerox_" + getCount(sceneStateId),
      generations: 5,
      exposure: 0.5,
      drag: 0.4,
      toner: 0.3,
      dirt: 0.5,
      paperColor: "#ffffff",
      inkColor: "#000000",
      transparentPaper: false,
      newDirt: 0,
    };
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uBlurred: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uBlurredPlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uMoment: { value: 0, type: "i32" },
      uShorter: { value: this.getShorter(), type: "f32" },
      uGenerations: { value: 0, type: "f32" },
      uExposure: { value: 0, type: "f32" },
      uDrag: { value: 0, type: "f32" },
      uToner: { value: 0, type: "f32" },
      uDirt: { value: 0, type: "f32" },
      uPaper: { value: [1, 1, 1, 1], type: "vec4<f32>" },
      uInk: { value: [0, 0, 0, 1], type: "vec4<f32>" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const { uniforms } = this.uniforms;
    uniforms.uShorter = this.getShorter();
    uniforms.uGenerations = between(0, this.getFieldValue("generations"), MOST_GENERATIONS);
    uniforms.uExposure = between(0, this.getFieldValue("exposure"), 1);
    uniforms.uDrag = between(0, this.getFieldValue("drag"), MOST_DRAG);
    uniforms.uToner = between(0, this.getFieldValue("toner"), 1);
    uniforms.uDirt = between(0, this.getFieldValue("dirt"), MOST_DIRT);
    uniforms.uPaper = this.getFieldBoolean("transparentPaper")
      ? [0, 0, 0, 0]
      : this.getColor("paperColor");
    uniforms.uInk = this.getColor("inkColor");
  }

  /** Multiplied by its alpha. */
  private getColor(field: "paperColor" | "inkColor"): number[] {
    const { red, green, blue, alpha } = new Color(this.getFieldValue(field));
    return [red * alpha, green * alpha, blue * alpha, alpha];
  }

  private getShorter(): number {
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    return Math.min(canvas.width, canvas.height);
  }

  private getAround(): number {
    return Math.max(AROUND * this.getShorter(), LEAST_AROUND);
  }

  /** The paper is where the layer is. */
  protected getShapeReach(): number {
    return 0;
  }

  protected getMostReach(): number {
    return this.getAround();
  }

  /** Just before it is drawn, when the time is that of this frame. */
  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    const elapsed: number =
      DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".elapsedTime",
      ) || 0;
    const perSecond = between(0, this.getFieldValue("newDirt"), MOST_PER_SECOND);
    this.uniforms.uniforms.uMoment = Math.floor(
      (elapsed / 1000) * perSecond + TIME_ROUNDING,
    );
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { uniforms } = this.uniforms;
    const { texture, margin, size } = this.blurred.draw(
      filterManager,
      input,
      this.getAround(),
      uniforms.uOrigin as Point,
      { last: this.getLastPixels(input), within: true },
    );
    uniforms.uBlurredPlace = [...margin, size];
    this.shader.resources.uBlurred = texture.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uBlurred = Texture.EMPTY.source;
    TexturePool.returnTexture(texture);
  }
}
