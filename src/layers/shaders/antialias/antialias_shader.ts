import type { UniformData } from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./antialias_shader.frag?raw";

export type AntialiasShaderState = ShaderLayerState & {
  /** How much the steps are smoothed, from 0 to 1. */
  strength: number;
  /** How much a colour or its transparency has to differ from the one beside it to be an edge, from 0 to 1. */
  threshold: number;
};

const from0To1 = (value: number): number => Math.min(Math.max(value, 0), 1);

export class AntialiasShader extends ShaderLayer {
  declare _state: AntialiasShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): AntialiasShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "antialias",
      name: "antialias_" + getCount(sceneStateId),
      strength: 1,
      threshold: 0.1,
    };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uStrength: { value: from0To1(this.getFieldValue("strength")), type: "f32" },
      uThreshold: { value: from0To1(this.getFieldValue("threshold")), type: "f32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uStrength = from0To1(this.getFieldValue("strength"));
    this.uniforms.uniforms.uThreshold = from0To1(this.getFieldValue("threshold"));
  }
}
