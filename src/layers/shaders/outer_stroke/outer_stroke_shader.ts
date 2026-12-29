import {
  type Application,
  Bounds,
  Color,
  type FilterSystem,
  type Point,
  type RenderSurface,
  Texture,
  TexturePool,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import { ROUNDING, ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between } from "../shape_behind_shader.js";
import edge from "./edge.frag?raw";
import { MOST_DISTANCE, NearestEdge } from "./nearest_edge.js";
import fragment from "./outer_stroke_shader.frag?raw";

export type OuterStrokeShaderState = ShaderLayerState & {
  color: string;
  /** In pixels. */
  thickness: number;
  /** How much of the thickness fades out: at 0 it ends as sharply as a pixel allows, and at 1 all of it fades. */
  softness: number;
  /** From this alpha on, a pixel belongs to the shape that has the stroke around it. */
  alphaThreshold: number;
};

const bounds = new Bounds();

export class OuterStrokeShader extends ShaderLayer {
  declare _state: OuterStrokeShaderState;
  fragment: string = edge + fragment;
  private nearestEdge!: NearestEdge;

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
    this.nearestEdge = new NearestEdge();
    // PixiJS asks for it each time it draws, and only then is the place of the layer up to date.
    Object.defineProperty(this.shader, "padding", {
      get: () => this.getRoom(),
    });
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uNearest: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uStrokeColor: { value: this.getColor(), type: "vec4<f32>" },
      uThickness: { value: this.getThickness(), type: "f32" },
      uSoftness: { value: this.getSoftness(), type: "f32" },
      uAlphaThreshold: { value: this.getFieldValue("alphaThreshold"), type: "f32" },
      uCell: { value: 1, type: "i32" },
      uMargin: { value: [0, 0], type: "vec2<i32>" },
      uCells: { value: [1, 1], type: "vec2<i32>" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const { uniforms } = this.uniforms;
    uniforms.uStrokeColor = this.getColor();
    uniforms.uThickness = this.getThickness();
    uniforms.uSoftness = this.getSoftness();
    uniforms.uAlphaThreshold = this.getFieldValue("alphaThreshold");
  }

  private getColor(): number[] {
    const { red, green, blue, alpha } = new Color(this.getFieldValue("color"));
    return [red, green, blue, alpha];
  }

  private getThickness(): number {
    return between(0, this.getFieldValue("thickness"), MOST_DISTANCE);
  }

  private getSoftness(): number {
    return between(0, this.getFieldValue("softness"), 1);
  }

  /**
   * How far around the picture is drawn too. The stroke reaches there, and what is beyond the edges of the scene has one
   * that reaches into it. It is never more than there is on any side, so what fits the scene exactly needs none.
   */
  private getRoom(): number {
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    const { minX, minY, maxX, maxY } = this.getBounds(bounds);
    const most = Math.max(
      Math.abs(minX),
      Math.abs(minY),
      Math.abs(canvas.width - maxX),
      Math.abs(canvas.height - maxY),
    );
    return Math.max(0, Math.ceil(Math.min(this.getThickness(), most - ROUNDING)));
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { uniforms } = this.uniforms;
    const thickness = this.getThickness();
    if (thickness === 0) {
      filterManager.applyFilter(this.shader, input, output, clearMode);
      return;
    }
    const { texture, cell, margin, cells } = this.nearestEdge.draw(
      filterManager,
      input,
      thickness,
      uniforms.uAlphaThreshold as number,
      uniforms.uOrigin as Point,
    );
    uniforms.uCell = cell;
    uniforms.uMargin = margin;
    uniforms.uCells = cells;
    this.shader.resources.uNearest = texture.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uNearest = Texture.EMPTY.source;
    TexturePool.returnTexture(texture);
  }

  unbind(): void {
    super.unbind();
    this.nearestEdge.destroy();
  }
}
