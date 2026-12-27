import type { UniformData } from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { OtherLayerShader } from "../other_layer_shader.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./rgblend_shader.frag?raw";

/** The shader's code counts these from 0. */
const BLEND_MODES = [
  "normal",
  "multiply",
  "screen",
  "overlay",
  "add",
  "subtract",
  "difference",
  "lighten",
  "darken",
] as const;

export type RGBlendMode = (typeof BLEND_MODES)[number];

export type RGBlendShaderState = ShaderLayerState & {
  /** How each channel blends with the same one of the other layer, which counts as the upper one. */
  redMode: RGBlendMode;
  greenMode: RGBlendMode;
  blueMode: RGBlendMode;
  /** The other layer. Without one, the shader changes nothing. */
  blendLayerId?: number;
};

export class RGBlendShader extends OtherLayerShader {
  declare _state: RGBlendShaderState;
  fragment: string = fragment;
  layerField = "blendLayerId";
  textureUniform = "uOtherTexture";
  matrixUniform = "uOtherMatrix";

  static getDefaultState(sceneStateId: string): RGBlendShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "rgblend",
      name: "rgblend_" + getCount(sceneStateId),
      redMode: "screen",
      greenMode: "multiply",
      blueMode: "difference",
    };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      ...super.setupUniformValues(),
      uModes: { value: this.getModes(), type: "vec3<i32>" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uModes = this.getModes();
  }

  private getModes(): Int32Array {
    const { redMode, greenMode, blueMode } = this._state;
    return Int32Array.from([redMode, greenMode, blueMode], (mode) =>
      Math.max(0, BLEND_MODES.indexOf(mode)),
    );
  }
}
