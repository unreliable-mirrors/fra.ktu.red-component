import type { UniformData } from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { OtherLayerShader } from "../other_layer_shader.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./mask_to_shader.frag?raw";
import vertex from "./mask_to_shader.vert?raw";

export type MaskToShaderState = ShaderLayerState & {
  lowThreshold: number;
  topThreshold: number;
  inverse: boolean;
  baseLayerId?: number;
};

export class MaskToShader extends OtherLayerShader {
  declare _state: MaskToShaderState;
  fragment: string = fragment;
  layerField = "baseLayerId";
  textureUniform = "uBaseTexture";
  matrixUniform = "uBaseMatrix";

  static getDefaultState(sceneStateId: string): MaskToShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "mask_to",
      name: "mask_to_" + getCount(sceneStateId),
      lowThreshold: 0.35,
      topThreshold: 0.65,
      inverse: false,
    };
  }

  constructor(sceneStateId: string, state: MaskToShaderState, owner: string) {
    super(sceneStateId, state, owner);
  }

  setupUniformValues(): { [key: string]: UniformData } {
    const lowThreshold = this.getFieldValue("lowThreshold");
    const topThreshold = this.getFieldValue("topThreshold");

    return {
      ...super.setupUniformValues(),
      uLowThreshold: { value: lowThreshold, type: "f32" },
      uTopThreshold: { value: topThreshold, type: "f32" },
      uInverse: { value: this.getFieldBoolean("inverse") ? 1 : 0, type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const legacyThreshold = this.getFieldValue("threshold") ?? 0.5;
    this.uniforms.uniforms.uLowThreshold =
      this.getFieldValue("lowThreshold") ?? legacyThreshold;
    this.uniforms.uniforms.uTopThreshold =
      this.getFieldValue("topThreshold") ?? legacyThreshold;
    this.uniforms.uniforms.uInverse = this.getFieldBoolean("inverse") ? 1 : 0;
  }

  getVertex(): string {
    return vertex;
  }
}
