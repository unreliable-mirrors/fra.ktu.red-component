import { getCount } from "../../../helpers/ids.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between, ShapeBehindShader } from "../shape_behind_shader.js";

export type OuterGlowShaderState = ShaderLayerState & {
  /** How far the glow reaches, in pixels. At 0 there is none. */
  size: number;
  /** How bright the glow is. At 1 it begins half as bright as its colour, and at 2 as bright. Above that it is fuller. */
  strength: number;
  color: string;
};

/** It makes the picture larger that is drawn, so there has to be an end. */
const LARGEST_SIZE = 200;
const MOST_STRENGTH = 4;

export class OuterGlowShader extends ShapeBehindShader {
  declare _state: OuterGlowShaderState;

  static getDefaultState(sceneStateId: string): OuterGlowShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "outer_glow",
      name: "outer_glow_" + getCount(sceneStateId),
      size: 20,
      strength: 2,
      color: "#ff0fc3",
    };
  }

  protected getSoftness(): number {
    return between(0, this.getFieldValue("size"), LARGEST_SIZE);
  }

  protected getStrength(): number {
    // Below one pixel it fades out, or something would be left at size 0 behind what is half transparent.
    return (
      between(0, this.getFieldValue("strength"), MOST_STRENGTH) *
      Math.min(this.getSoftness(), 1)
    );
  }
}
