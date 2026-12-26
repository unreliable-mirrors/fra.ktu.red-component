import {
  type Application,
  Color,
  type FilterSystem,
  Point,
  type Texture,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./halftone_shader.frag?raw";

export type HalftoneShaderState = ShaderLayerState & {
  size: number;
  /** How many degrees the dots are turned from their usual angles: black, and one colour, at 45. */
  angle: number;
  softness: number;
  mode: "one colour" | "cmyk";
  color: string;
  transparent: boolean;
};

export class HalftoneShader extends ShaderLayer {
  declare _state: HalftoneShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): HalftoneShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "halftone",
      name: "halftone_" + getCount(sceneStateId),
      size: 8,
      angle: 0,
      softness: 0,
      mode: "one colour",
      color: "#000000",
      transparent: false,
    };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uMiddle: { value: new Point(), type: "vec2<f32>" },
      uCellSize: { value: this.getFieldValue("size"), type: "f32" },
      uAngle: { value: this.getFieldValue("angle"), type: "f32" },
      uSoftness: { value: this.getFieldValue("softness"), type: "f32" },
      uCmyk: { value: this.getCmyk(), type: "i32" },
      uTransparent: { value: this.getTransparent(), type: "i32" },
      uColor: { value: this.getColor(), type: "vec4<f32>" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uCellSize = this.getFieldValue("size");
    this.uniforms.uniforms.uAngle = this.getFieldValue("angle");
    this.uniforms.uniforms.uSoftness = this.getFieldValue("softness");
    this.uniforms.uniforms.uCmyk = this.getCmyk();
    this.uniforms.uniforms.uTransparent = this.getTransparent();
    this.uniforms.uniforms.uColor = this.getColor();
  }

  private getCmyk(): number {
    return this.getFieldValue("mode") === "cmyk" ? 1 : 0;
  }

  private getTransparent(): number {
    return this.getFieldBoolean("transparent") ? 1 : 0;
  }

  private getColor(): number[] {
    const color = new Color(this.getFieldValue("color"));
    return [color.red, color.green, color.blue, color.alpha];
  }

  /** The grid starts at the middle of the layer or the scene, also where part of it is outside the scene. */
  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    const middle = this.uniforms.uniforms.uMiddle as Point;
    this.getMiddle(middle);
    middle.set(middle.x - this.start.x, middle.y - this.start.y);
  }

  /** Puts the middle, as a place in the scene, into `middle`. */
  private getMiddle(middle: Point): void {
    const layer = this.getOwnLayer();
    if (!layer) {
      const { canvas } = DataStore.getInstance().getStore(
        "application",
      ) as Application;
      middle.set(canvas.width / 2, canvas.height / 2);
      return;
    }
    const { anchor, texture, worldTransform } = layer.mainSprite;
    middle.set(
      (0.5 - anchor.x) * texture.orig.width,
      (0.5 - anchor.y) * texture.orig.height,
    );
    worldTransform.apply(middle, middle);
  }
}
