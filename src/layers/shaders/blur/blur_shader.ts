import {
  type FilterSystem,
  type Point,
  type RenderSurface,
  Texture,
  TexturePool,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import blurredPicture from "../blurred_picture.frag?raw";
import { isNarrow, toLastPlaces } from "../blurred.js";
import blurring from "../blurring.frag?raw";
import { BlurringShader } from "../blurring_shader.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import smooth from "../smooth.frag?raw";
import fragment from "./blur_shader.frag?raw";

export type BlurShaderState = ShaderLayerState & {
  /** How strong the blur is, in pixels. It fades out at almost one and a half times as many. */
  radius: number;
  /** The shape stays sharp, and only the colours in it are blurred. */
  ignoreAlpha: boolean;
};

export class BlurShader extends BlurringShader {
  declare _state: BlurShaderState;
  fragment: string = blurring + smooth + blurredPicture + fragment;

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

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uBlurred: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uBlurredPlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uNarrow: { value: 1, type: "f32" },
      uLast: { value: [0, 0, 1, 1], type: "vec4<f32>" },
      uIgnoreAlpha: { value: this.keepsShape() ? 1 : 0, type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uIgnoreAlpha = this.keepsShape() ? 1 : 0;
  }

  protected getShapeReach(): number {
    return this.keepsShape() ? 0 : this.getReach("radius");
  }

  protected getMostReach(): number {
    return this.getReach("radius");
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { uniforms } = this.uniforms;
    const reach = this.getReach("radius");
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
    this.shader.resources.uBlurred = texture.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uBlurred = Texture.EMPTY.source;
    TexturePool.returnTexture(texture);
  }
}
