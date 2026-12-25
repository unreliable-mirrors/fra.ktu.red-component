import {
  type Application,
  Color,
  type FilterSystem,
  Matrix,
  Point,
  Sprite,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import type { DisplayLayer } from "../../display/display_layer.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./halftone_shader.frag?raw";

export type HalftoneShaderState = ShaderLayerState & {
  size: number;
  angle: number;
  softness: number;
  mode: "one colour" | "cmyk";
  color: string;
  transparent: boolean;
};

export class HalftoneShader extends ShaderLayer {
  declare _state: HalftoneShaderState;
  fragment: string = fragment;
  /** Stands at the scene's upper left corner, to find out where what is drawn begins. */
  private corner = new Sprite();
  private cornerMatrix = new Matrix();

  static getDefaultState(sceneStateId: string): HalftoneShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "halftone",
      name: "halftone_" + getCount(sceneStateId),
      size: 8,
      angle: 45,
      softness: 0,
      mode: "one colour",
      color: "#000000",
      transparent: false,
    };
  }

  buildShader(): void {
    super.buildShader();
    const filter = this.shader;
    // Only while it is drawn are the place of what it is drawn on, and that of the layer, known and up to date.
    filter.apply = (filterManager, input, output, clearMode) => {
      this.placeGrid(filterManager);
      filterManager.applyFilter(filter, input, output, clearMode);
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
  private placeGrid(filterManager: FilterSystem): void {
    const { tx, ty } = filterManager.calculateSpriteMatrix(
      this.cornerMatrix,
      this.corner,
    );
    const middle = this.uniforms.uniforms.uMiddle as Point;
    this.getMiddle(middle);
    middle.set(middle.x - tx, middle.y - ty);
  }

  /** Puts the middle, as a place in the scene, into `middle`. */
  private getMiddle(middle: Point): void {
    if (this.owner === this.sceneStateId + ".shaders") {
      const { canvas } = DataStore.getInstance().getStore(
        "application",
      ) as Application;
      middle.set(canvas.width / 2, canvas.height / 2);
      return;
    }
    const layer = DataStore.getInstance().getStore(
      "instances." + this.owner.slice(0, -".shaders".length),
    ) as DisplayLayer;
    const { anchor, texture, worldTransform } = layer.mainSprite;
    middle.set(
      (0.5 - anchor.x) * texture.orig.width,
      (0.5 - anchor.y) * texture.orig.height,
    );
    worldTransform.apply(middle, middle);
  }
}
