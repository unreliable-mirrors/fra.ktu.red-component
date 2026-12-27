import { Color, type UniformData } from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { getFunColor } from "../../../helpers/sparkle.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./bichromatic_split_shader.frag?raw";

export type BichromaticSplitShaderState = ShaderLayerState & {
  lowColor: string;
  highColor: string;
  threshold: number;
  /** How many levels of lightness there are, or 0 to leave it smooth. */
  steps: number;
  /** Each side is exactly its colour, with the lightness of that colour too. */
  flatColors: boolean;
};

/** More than these can't be told apart in 8 bits. */
const MOST_STEPS = 256;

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
      steps: 0,
      flatColors: false,
    };
  }

  constructor(
    sceneStateId: string,
    state: BichromaticSplitShaderState,
    owner: string,
  ) {
    super(sceneStateId, state, owner);
  }

  private getSteps(): number {
    const steps = Math.round(this.getFieldValue("steps")) || 0;
    return Math.min(Math.max(steps, 0), MOST_STEPS);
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
      uSteps: { value: this.getSteps(), type: "f32" },
      uFlatColors: {
        value: this.getFieldBoolean("flatColors") ? 1 : 0,
        type: "i32",
      },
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
    this.uniforms.uniforms.uSteps = this.getSteps();
    this.uniforms.uniforms.uFlatColors = this.getFieldBoolean("flatColors")
      ? 1
      : 0;
  }
}
