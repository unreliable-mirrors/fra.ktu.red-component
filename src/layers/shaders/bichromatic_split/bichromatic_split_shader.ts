import { Color, type UniformData } from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { getFunColor } from "../../../helpers/sparkle.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./bichromatic_split_shader.frag?raw";

export type BichromaticSplitShaderState = ShaderLayerState & {
  lowColor: string;
  highColor: string;
  threshold: number;
};

export class BichromaticSplitShader extends ShaderLayer {
  declare _state: BichromaticSplitShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): BichromaticSplitShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "bichromatic_split",
      name: "bichromatic_split_" + getCount(sceneStateId),
      lowColor: getFunColor(),
      highColor: getFunColor(),
      threshold: 0.5,
    };
  }

  constructor(
    sceneStateId: string,
    state: BichromaticSplitShaderState,
    owner: string,
  ) {
    super(sceneStateId, state, owner);
    console.trace();
  }

  setupUniformValues(): { [key: string]: UniformData } {
    const lowColor = new Color(this.getFieldValue("lowColor"));
    const highColor = new Color(this.getFieldValue("highColor"));
    return {
      uLowColor: {
        value: [lowColor.red, lowColor.green, lowColor.blue, lowColor.alpha],
        type: "vec4<f32>",
      },
      uHighColor: {
        value: [highColor.red, highColor.green, highColor.blue, highColor.alpha],
        type: "vec4<f32>",
      },
      uThreshold: { value: this.getFieldValue("threshold"), type: "f32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const lowColor = new Color(this.getFieldValue("lowColor"));
    const highColor = new Color(this.getFieldValue("highColor"));
    this.uniforms.uniforms.uLowColor = [
      lowColor.red,
      lowColor.green,
      lowColor.blue,
      lowColor.alpha,
    ];
    this.uniforms.uniforms.uHighColor = [
      highColor.red,
      highColor.green,
      highColor.blue,
      highColor.alpha,
    ];
    this.uniforms.uniforms.uThreshold = this.getFieldValue("threshold");
  }
}
