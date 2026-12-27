import { getCount } from "../../../helpers/ids.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between, ShapeBehindShader } from "../shape_behind_shader.js";

export type DropShadowShaderState = ShaderLayerState & {
  /** Where the shadow falls, in degrees, clockwise as a layer turns: 0 is to the right, and 90 is down. */
  angle: number;
  /** In pixels. Below 0 the shadow falls on the other side. */
  distance: number;
  /** How far the shadow fades out beyond its shape, in pixels. At 0 it has a hard edge. */
  softness: number;
  /** How opaque the shadow is, from 0 to 1. */
  strength: number;
  color: string;
};

/** Both make the picture larger that is drawn, so there has to be an end. */
const LONGEST_DISTANCE = 500;
const MOST_SOFTNESS = 200;

export class DropShadowShader extends ShapeBehindShader {
  declare _state: DropShadowShaderState;

  static getDefaultState(sceneStateId: string): DropShadowShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "drop_shadow",
      name: "drop_shadow_" + getCount(sceneStateId),
      angle: 45,
      distance: 10,
      softness: 10,
      strength: 0.75,
      color: "#000000",
    };
  }

  protected getOffset(): [x: number, y: number] {
    const angle = (this.getFieldValue("angle") * Math.PI) / 180;
    const distance = between(
      -LONGEST_DISTANCE,
      this.getFieldValue("distance"),
      LONGEST_DISTANCE,
    );
    return [Math.cos(angle) * distance, Math.sin(angle) * distance];
  }

  protected getSoftness(): number {
    return between(0, this.getFieldValue("softness"), MOST_SOFTNESS);
  }

  protected getStrength(): number {
    return between(0, this.getFieldValue("strength"), 1);
  }
}
