import {
  Color,
  type FilterSystem,
  type Texture,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./strobe_shader.frag?raw";

export type StrobeShaderState = ShaderLayerState & {
  /** Flashes per second. From 3 on, they can cause seizures in people with photosensitive epilepsy. */
  speed: number;
  /** How much of the time it flashes, from 0 to 1. Each flash comes at the end of its turn, so a scene begins without one. */
  flash: number;
  /** What the picture becomes during a flash. */
  mode: "colour" | "negative" | "transparent";
  color: string;
};

const MODES: StrobeShaderState["mode"][] = ["colour", "negative", "transparent"];
/** The tenth frame of an export is at a third of a second, although its time is a little less than that. */
const ROUNDING = 0.000001;

export class StrobeShader extends ShaderLayer {
  declare _state: StrobeShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): StrobeShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "strobe",
      name: "strobe_" + getCount(sceneStateId),
      speed: 2,
      flash: 0.5,
      mode: "colour",
      color: "#ffffff",
    };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uFlashing: { value: 0, type: "i32" },
      uMode: { value: this.getMode(), type: "i32" },
      uColor: { value: this.getColor(), type: "vec4<f32>" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uMode = this.getMode();
    this.uniforms.uniforms.uColor = this.getColor();
  }

  /** Whether it flashes depends on the scene's time only, so the preview and every export show the same. */
  private isFlashing(): boolean {
    const seconds =
      (DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".elapsedTime",
      ) || 0) / 1000;
    const turns = seconds * Math.max(0, this.getFieldValue("speed") || 0);
    const inTurn = turns + ROUNDING - Math.floor(turns + ROUNDING);
    const flash = Math.min(Math.max(this.getFieldValue("flash") || 0, 0), 1);
    return inTurn >= 1 - flash;
  }

  private getMode(): number {
    return Math.max(0, MODES.indexOf(this._state.mode));
  }

  private getColor(): number[] {
    const color = new Color(this.getFieldValue("color"));
    return [color.red, color.green, color.blue, color.alpha];
  }

  /** Just before it is drawn, when the time is the one of this frame. */
  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    this.uniforms.uniforms.uFlashing = Number(this.isFlashing());
  }
}
