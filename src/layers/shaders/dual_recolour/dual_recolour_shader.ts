import { Color, type UniformData } from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { getFunColor } from "../../../helpers/sparkle.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./dual_recolour_shader.frag?raw";

/** Both pairs look at the original picture, so two colours can change places. */
export type DualRecolourShaderState = ShaderLayerState & {
  fromColor1: string;
  toColor1: string;
  /** How far red, green and blue may each be from those of `fromColor1`, from 0 to 1. */
  threshold1: number;
  /** Where both pairs match, the one whose `from` is nearer wins, and the first if they are equally far. */
  fromColor2: string;
  toColor2: string;
  threshold2: number;
  /** How far around the thresholds it fades into the original, from 0 to 1. At 0 the edge is hard, as in Recolour. */
  softness: number;
  /** For both pairs. */
  onlyHue: boolean;
  onlySaturation: boolean;
  onlyLightness: boolean;
};

export class DualRecolourShader extends ShaderLayer {
  declare _state: DualRecolourShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): DualRecolourShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "dual_recolour",
      name: "dual_recolour_" + getCount(sceneStateId),
      fromColor1: "#000000",
      toColor1: getFunColor(),
      threshold1: 0.4,
      fromColor2: "#ffffff",
      toColor2: getFunColor(),
      threshold2: 0.4,
      softness: 0,
      onlyHue: false,
      onlySaturation: false,
      onlyLightness: false,
    };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uFromColor1: { value: this.getColor("fromColor1"), type: "vec4<f32>" },
      uToColor1: { value: this.getColor("toColor1"), type: "vec4<f32>" },
      uThreshold1: { value: this.getFieldValue("threshold1"), type: "f32" },
      uFromColor2: { value: this.getColor("fromColor2"), type: "vec4<f32>" },
      uToColor2: { value: this.getColor("toColor2"), type: "vec4<f32>" },
      uThreshold2: { value: this.getFieldValue("threshold2"), type: "f32" },
      uSoftness: { value: this.getSoftness(), type: "f32" },
      uOnlyHue: { value: this.getFlag("onlyHue"), type: "i32" },
      uOnlySaturation: { value: this.getFlag("onlySaturation"), type: "i32" },
      uOnlyLightness: { value: this.getFlag("onlyLightness"), type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    for (const [name, { value }] of Object.entries(this.setupUniformValues())) {
      this.uniforms.uniforms[name] = value;
    }
  }

  private getColor(field: string): number[] {
    const color = new Color(this.getFieldValue(field));
    return [color.red, color.green, color.blue, color.alpha];
  }

  private getSoftness(): number {
    return Math.min(Math.max(this.getFieldValue("softness"), 0), 1);
  }

  private getFlag(field: string): number {
    return this.getFieldBoolean(field) ? 1 : 0;
  }
}
