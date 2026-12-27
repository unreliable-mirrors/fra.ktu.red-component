import {
  type Application,
  Bounds,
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
import { BlurredAlpha } from "../blurred_alpha.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./drop_shadow_shader.frag?raw";

export type DropShadowShaderState = ShaderLayerState & {
  /** Where the shadow falls, in degrees, clockwise as a layer turns: 0 is to the right, and 90 is down. */
  angle: number;
  /** In pixels. Below 0 the shadow falls on the other side. */
  distance: number;
  /** How far the shadow fades out beyond its shape, in pixels. At 0 it has a hard edge. */
  softness: number;
  /** How opaque the shadow is, from 0 to 1. */
  strength: number;
  color: string;
};

/** Both make the picture larger that is drawn, so there has to be an end. */
const LONGEST_DISTANCE = 500;
const MOST_SOFTNESS = 200;

const bounds = new Bounds();

const between = (least: number, value: number, most: number): number =>
  Math.min(Math.max(value || 0, least), most);

export class DropShadowShader extends ShaderLayer {
  declare _state: DropShadowShaderState;
  fragment: string = fragment;
  private blurredAlpha!: BlurredAlpha;

  static getDefaultState(sceneStateId: string): DropShadowShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "drop_shadow",
      name: "drop_shadow_" + getCount(sceneStateId),
      angle: 45,
      distance: 10,
      softness: 10,
      strength: 0.75,
      color: "#000000",
    };
  }

  buildShader(): void {
    super.buildShader();
    this.blurredAlpha = new BlurredAlpha();
    // PixiJS asks for it each time it draws, and only then is the place of the layer up to date.
    Object.defineProperty(this.shader, "padding", {
      get: () => this.getRoom(),
    });
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uBlurred: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uBlurredPlace: { value: [0, 0, 1, 1], type: "vec4<f32>" },
      uColor: { value: this.getColor(), type: "vec4<f32>" },
      uStrength: { value: this.getStrength(), type: "f32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uColor = this.getColor();
    this.uniforms.uniforms.uStrength = this.getStrength();
  }

  private getDistance(): number {
    return between(
      -LONGEST_DISTANCE,
      this.getFieldValue("distance"),
      LONGEST_DISTANCE,
    );
  }

  private getSoftness(): number {
    return between(0, this.getFieldValue("softness"), MOST_SOFTNESS);
  }

  private getStrength(): number {
    return between(0, this.getFieldValue("strength"), 1);
  }

  private getColor(): number[] {
    const color = new Color(this.getFieldValue("color"));
    return [color.red, color.green, color.blue, color.alpha];
  }

  /**
   * How far around the picture is drawn too. The shadow falls there, and what is beyond the edges of the scene casts one
   * into it. It is never more than there is on any side, so what fits the scene exactly needs none.
   */
  private getRoom(): number {
    if (!this._state.visible) {
      return 0;
    }
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    const { minX, minY, maxX, maxY } = this.getDrawn().getFastGlobalBounds(
      true,
      bounds,
    );
    const most = Math.max(
      Math.abs(minX),
      Math.abs(minY),
      Math.abs(canvas.width - maxX),
      Math.abs(canvas.height - maxY),
    );
    const reach = Math.abs(this.getDistance()) + this.getSoftness() + 1;
    return Math.ceil(Math.min(reach, most));
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { texture, margin } = this.blurredAlpha.draw(
      filterManager,
      input,
      this.getSoftness(),
      this.uniforms.uniforms.uOrigin as Point,
    );
    const angle = (this.getFieldValue("angle") * Math.PI) / 180;
    const distance = this.getDistance();
    this.uniforms.uniforms.uBlurredPlace = [
      margin[0] - Math.cos(angle) * distance,
      margin[1] - Math.sin(angle) * distance,
      1 / texture.source.width,
      1 / texture.source.height,
    ];
    this.shader.resources.uBlurred = texture.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uBlurred = Texture.EMPTY.source;
    TexturePool.returnTexture(texture);
  }

  unbind(): void {
    super.unbind();
    this.blurredAlpha.destroy();
  }
}
