import {
  type Application,
  Bounds,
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
import blurredPicture from "../blurred_picture.frag?raw";
import { Blurred, isNarrow, type LastPixels, toLastPlaces } from "../blurred.js";
import blurring from "../blurring.frag?raw";
import { ROUNDING, ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between } from "../shape_behind_shader.js";
import fragment from "./blur_shader.frag?raw";

export type BlurShaderState = ShaderLayerState & {
  /** How strong the blur is, in pixels. It fades out at almost one and a half times as many. */
  radius: number;
  /** The shape stays sharp, and only the colours in it are blurred. */
  ignoreAlpha: boolean;
};

/**
 * A radius used to be that of a disc of 65 samples. A blur with a smooth end that reaches so many times as far
 * spreads a picture as much.
 */
const REACH = 1.44;
/** A scene of any size is almost one colour by then. */
const MOST_RADIUS = 2000;
/** So much of what is beyond the edges of the scene counts at most, as it makes the picture larger that is drawn. */
const MOST_BEYOND = 100;

const bounds = new Bounds();

export class BlurShader extends ShaderLayer {
  declare _state: BlurShaderState;
  fragment: string = blurring + blurredPicture + fragment;
  private blurred!: Blurred;

  static getDefaultState(sceneStateId: string): BlurShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "blur",
      name: "blur_" + getCount(sceneStateId),
      radius: 5,
      ignoreAlpha: false,
    };
  }

  constructor(sceneStateId: string, state: BlurShaderState, owner: string) {
    super(sceneStateId, state, owner);
  }

  buildShader(): void {
    super.buildShader();
    this.blurred = new Blurred();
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
      uBlurredPlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uBlurredSize: { value: [1, 1], type: "vec2<f32>" },
      uNarrow: { value: 1, type: "f32" },
      uLast: { value: [0, 0, 1, 1], type: "vec4<f32>" },
      uIgnoreAlpha: { value: this.keepsShape() ? 1 : 0, type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uIgnoreAlpha = this.keepsShape() ? 1 : 0;
  }

  private keepsShape(): boolean {
    return this.getFieldBoolean("ignoreAlpha");
  }

  /** How far the colours of a pixel go beyond it. Without a radius that is nowhere. */
  private getReach(): number {
    const radius = between(0, Math.abs(this.getFieldValue("radius")), MOST_RADIUS);
    return Math.hypot(1, REACH * radius) - 1;
  }

  /** From the edges of what it is on to those of the scene, on the left, at the top, on the right and at the bottom. */
  private getDistances(): number[] {
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    const { minX, minY, maxX, maxY } = this.getBounds(bounds);
    return [minX, minY, canvas.width - maxX, canvas.height - maxY];
  }

  /**
   * How far around the picture is drawn too. The blur goes past its edges, and what is beyond the edges of the scene
   * reaches into it. It is never more than there is on any side, so what fits the scene exactly needs none.
   */
  private getRoom(): number {
    if (this.keepsShape()) return 0;
    const most = Math.max(
      ...this.getDistances().map((distance) => Math.max(distance, Math.min(-distance, MOST_BEYOND))),
    );
    return Math.ceil(Math.min(this.getReach() + 1, most - ROUNDING));
  }

  /**
   * Nobody sees that a picture ends at an edge of the scene or beyond it, so there its last pixels go on, or whatever fills
   * the scene would fade at its edges. Elsewhere there is nothing beside it.
   */
  private getLastPixels(input: Texture): LastPixels {
    const { width, height } = input.frame;
    const { x, y } = this.start;
    const [left, top, right, bottom] = this.getDistances().map(
      (distance) => distance <= ROUNDING,
    );
    const { minX, minY, maxX, maxY } = bounds;
    // Only whole pixels, as one that is partly covered is partly transparent.
    return [
      left ? Math.max(Math.ceil(minX - ROUNDING) - x, 0) + 0.5 : -Infinity,
      top ? Math.max(Math.ceil(minY - ROUNDING) - y, 0) + 0.5 : -Infinity,
      right ? Math.min(Math.floor(maxX + ROUNDING) - x, width) - 0.5 : Infinity,
      bottom ? Math.min(Math.floor(maxY + ROUNDING) - y, height) - 0.5 : Infinity,
    ];
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { uniforms } = this.uniforms;
    const reach = this.getReach();
    const last = this.getLastPixels(input);
    uniforms.uLast = toLastPlaces(last, input.source);
    if (isNarrow(reach)) {
      uniforms.uNarrow = reach + 1;
      filterManager.applyFilter(this.shader, input, output, clearMode);
      return;
    }

    uniforms.uNarrow = 0;
    const { texture, margin, size } = this.blurred.draw(
      filterManager,
      input,
      reach,
      uniforms.uOrigin as Point,
      { last, within: true },
    );
    uniforms.uBlurredPlace = [...margin, size];
    uniforms.uBlurredSize = [texture.source.pixelWidth, texture.source.pixelHeight];
    this.shader.resources.uBlurred = texture.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uBlurred = Texture.EMPTY.source;
    TexturePool.returnTexture(texture);
  }

  unbind(): void {
    super.unbind();
    this.blurred.destroy();
  }
}
