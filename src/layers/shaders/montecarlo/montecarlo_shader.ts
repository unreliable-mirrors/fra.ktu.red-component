import type { UniformData } from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import noise from "../noise.frag?raw";
import fragment from "./montecarlo_shader.frag?raw";

export type MontecarloShaderState = ShaderLayerState & {
  strength: number;
  not: boolean;
};

export class MontecarloShader extends ShaderLayer {
  declare _state: MontecarloShaderState;
  fragment: string = noise + fragment;

  static getDefaultState(sceneStateId: string): MontecarloShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "montecarlo",
      name: "montecarlo_" + getCount(sceneStateId),
      strength: 0.1,
      not: false,
    };
  }

  constructor(
    sceneStateId: string,
    state: MontecarloShaderState,
    owner: string,
  ) {
    super(sceneStateId, state, owner);
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uStrength: { value: this.getFieldValue("strength"), type: "f32" },
      uNot: { value: this.getFieldValue("not"), type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uStrength = this.getFieldValue("strength");
    this.uniforms.uniforms.uNot = this.getFieldValue("not");
  }
}
