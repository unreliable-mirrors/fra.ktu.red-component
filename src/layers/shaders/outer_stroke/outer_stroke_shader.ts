import { type Application, Bounds, Color, type UniformData } from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import type { DisplayLayer } from "../../display/display_layer.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./outer_stroke_shader.frag?raw";

export type OuterStrokeShaderState = ShaderLayerState & {
  color: string;
  thickness: number;
  softness: number;
  alphaThreshold: number;
};

export class OuterStrokeShader extends ShaderLayer {
  declare _state: OuterStrokeShaderState;
  fragment: string = fragment;
  private bounds = new Bounds();

  static getDefaultState(sceneStateId: string): OuterStrokeShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "outer_stroke",
      name: "outer_stroke_" + getCount(sceneStateId),
      color: "#000000",
      thickness: 3,
      softness: 0,
      alphaThreshold: 0.5,
    };
  }

  constructor(
    sceneStateId: string,
    state: OuterStrokeShaderState,
    owner: string,
  ) {
    super(sceneStateId, state, owner);
  }

  buildShader(): void {
    super.buildShader();
    // PixiJS asks for it each time it draws, and only then is the place of the layer up to date.
    Object.defineProperty(this.shader, "padding", {
      get: () => this.getRoom(),
    });
  }

  setupUniformValues(): { [key: string]: UniformData } {
    const strokeColor = new Color(this.getFieldValue("color"));
    return {
      uStrokeColor: {
        value: [
          strokeColor.red,
          strokeColor.green,
          strokeColor.blue,
          strokeColor.alpha,
        ],
        type: "vec4<f32>",
      },
      uThickness: { value: this.getFieldValue("thickness"), type: "f32" },
      uSoftness: { value: this.getFieldValue("softness"), type: "f32" },
      uAlphaThreshold: {
        value: this.getFieldValue("alphaThreshold"),
        type: "f32",
      },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const strokeColor = new Color(this.getFieldValue("color"));
    this.uniforms.uniforms.uStrokeColor = [
      strokeColor.red,
      strokeColor.green,
      strokeColor.blue,
      strokeColor.alpha,
    ];
    this.uniforms.uniforms.uThickness = this.getFieldValue("thickness");
    this.uniforms.uniforms.uSoftness = this.getFieldValue("softness");
    this.uniforms.uniforms.uAlphaThreshold = this.getFieldValue("alphaThreshold");
  }

  /**
   * How far around the picture is drawn too, as the stroke goes beyond the edges of a picture that reaches up to them.
   * What covers the whole scene needs none, and with it the shaders before this one would see an edge there.
   */
  private getRoom(): number {
    if (!this._state.visible) {
      return 0;
    }
    const { stage, canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    const drawn =
      this.owner === this.sceneStateId + ".shaders"
        ? stage
        : (
            DataStore.getInstance().getStore(
              "instances." + this.owner.slice(0, -".shaders".length),
            ) as DisplayLayer
          ).mainSprite;
    const { minX, minY, maxX, maxY } = drawn.getFastGlobalBounds(
      true,
      this.bounds,
    );
    const coversScene =
      minX <= 0 && minY <= 0 && maxX >= canvas.width && maxY >= canvas.height;
    return coversScene
      ? 0
      : Math.max(0, Math.ceil(this.getFieldValue("thickness")));
  }
}
