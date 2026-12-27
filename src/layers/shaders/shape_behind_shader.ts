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
import { DataStore } from "../../ktu/ui/core/data_store.js";
import { BlurredAlpha } from "./blurred_alpha.js";
import { ShaderLayer, type ShaderLayerState } from "./shader_layer.js";
import fragment from "./shape_behind.frag?raw";

export type ShapeBehindShaderState = ShaderLayerState & {
  strength: number;
  color: string;
};

const bounds = new Bounds();

export const between = (least: number, value: number, most: number): number =>
  Math.min(Math.max(value || 0, least), most);

/** The shape of the picture in one colour, blurred, behind the picture: a shadow or a glow. */
export abstract class ShapeBehindShader extends ShaderLayer {
  declare _state: ShapeBehindShaderState;
  fragment: string = fragment;
  private blurredAlpha!: BlurredAlpha;

  /** How far the shape fades out beyond that of the picture, in pixels. */
  protected abstract getSoftness(): number;

  /** How opaque the shape is. Above 1 it is fuller, and still fades to nothing. */
  protected abstract getStrength(): number;

  /** How far the shape is moved to the right and down, in pixels. */
  protected getOffset(): [x: number, y: number] {
    return [0, 0];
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

  private getColor(): number[] {
    const color = new Color(this.getFieldValue("color"));
    return [color.red, color.green, color.blue, color.alpha];
  }

  /**
   * How far around the picture is drawn too. The shape reaches there, and what is beyond the edges of the scene has one
   * that reaches into it. It is never more than there is on any side, so what fits the scene exactly needs none.
   */
  private getRoom(): number {
    if (!this._state.visible) {
      return 0;
    }
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    const { minX, minY, maxX, maxY } = this.getBounds(bounds);
    const most = Math.max(
      Math.abs(minX),
      Math.abs(minY),
      Math.abs(canvas.width - maxX),
      Math.abs(canvas.height - maxY),
    );
    const reach = Math.hypot(...this.getOffset()) + this.getSoftness() + 1;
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
    const [x, y] = this.getOffset();
    this.uniforms.uniforms.uBlurredPlace = [
      margin[0] - x,
      margin[1] - y,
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
