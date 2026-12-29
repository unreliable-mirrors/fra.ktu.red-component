import {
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
import { BlurringShader } from "../blurring_shader.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between } from "../shape_behind_shader.js";
import data from "./edge_data.frag?raw";
import { cellOf, distanceOf, EdgeFinder, endsOf, MOST_THICKNESS } from "./edge_finder.js";
import fragment from "./edges_shader.frag?raw";

export type EdgesShaderState = ShaderLayerState & {
  /** How much both sides of an edge have to differ, from 0 to 1, which is from black to white. */
  threshold: number;
  /** How much the picture is blurred before, in pixels, as in Blur. More leaves only the large shapes. */
  smoothing: number;
  /** Of the lines, in pixels. */
  thickness: number;
  color: string;
  /** The lines have the colours of the picture, instead of `color`. */
  pictureColors: boolean;
  /** What the lines lie on. */
  background: "transparent" | "colour" | "picture";
  backgroundColor: string;
  /** How strong each edge is, as a glow, instead of clean lines. */
  soft: boolean;
};

const BACKGROUNDS: EdgesShaderState["background"][] = ["transparent", "colour", "picture"];
/** Less than this is rounding, and there would be an edge everywhere. */
const LEAST_THRESHOLD = 0.01;

export class EdgesShader extends BlurringShader {
  declare _state: EdgesShaderState;
  fragment: string = data + fragment;
  private finder!: EdgeFinder;

  static getDefaultState(sceneStateId: string): EdgesShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "edges",
      name: "edges_" + getCount(sceneStateId),
      threshold: 0.12,
      smoothing: 3,
      thickness: 3,
      color: "#ff0fc3",
      pictureColors: false,
      background: "transparent",
      backgroundColor: "#000000",
      soft: false,
    };
  }

  buildShader(): void {
    super.buildShader();
    this.finder = new EdgeFinder();
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return {
      uStrength: Texture.EMPTY.source,
      uLines: Texture.EMPTY.source,
      uNearest: Texture.EMPTY.source,
    };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uThreshold: { value: this.getThreshold(), type: "f32" },
      uThickness: { value: this.getThickness(), type: "f32" },
      uColor: { value: this.getColor("color"), type: "vec4<f32>" },
      uPictureColors: { value: this.getFieldBoolean("pictureColors") ? 1 : 0, type: "i32" },
      uBackground: { value: this.getBackground(), type: "i32" },
      uBackgroundColor: { value: this.getColor("backgroundColor"), type: "vec4<f32>" },
      uCell: { value: 1, type: "i32" },
      uEnds: { value: [0, 0, 1, 1], type: "vec4<f32>" },
      uDistance: { value: 1, type: "f32" },
      uSoft: { value: this.isSoft() ? 1 : 0, type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const { uniforms } = this.uniforms;
    uniforms.uThreshold = this.getThreshold();
    uniforms.uThickness = this.getThickness();
    uniforms.uColor = this.getColor("color");
    uniforms.uPictureColors = this.getFieldBoolean("pictureColors") ? 1 : 0;
    uniforms.uBackground = this.getBackground();
    uniforms.uBackgroundColor = this.getColor("backgroundColor");
    uniforms.uSoft = this.isSoft() ? 1 : 0;
  }

  private getThreshold(): number {
    return Math.max(this.getFieldValue("threshold") || 0, LEAST_THRESHOLD);
  }

  private getThickness(): number {
    return between(0, this.getFieldValue("thickness"), MOST_THICKNESS);
  }

  private isSoft(): boolean {
    return this.getFieldBoolean("soft");
  }

  private getColor(field: "color" | "backgroundColor"): number[] {
    const { red, green, blue, alpha } = new Color(this.getFieldValue(field));
    return [red, green, blue, alpha];
  }

  private getBackground(): number {
    return Math.max(0, BACKGROUNDS.indexOf(this._state.background));
  }

  /** A soft line is as wide as the picture is blurred. */
  private getBlur(): number {
    const smoothing = this.getReach("smoothing");
    return this.isSoft() ? Math.hypot(smoothing, this.getThickness()) : smoothing;
  }

  /** How far a line is from the middle of an edge. */
  private getLineReach(): number {
    if (this.getThickness() === 0) return 0;
    return this.isSoft() ? 2 * this.getBlur() : this.getThickness() / 2 + 1;
  }

  protected getShapeReach(): number {
    return this.getLineReach();
  }

  protected getMostReach(): number {
    return this.getLineReach() && this.getLineReach() + 2 * this.getBlur();
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const thickness = this.getThickness();
    if (thickness === 0) {
      filterManager.applyFilter(this.shader, input, output, clearMode);
      return;
    }
    const { finder } = this;
    const last = this.getLastPixels(input);
    this.uniforms.uniforms.uEnds = endsOf(input, last);
    this.uniforms.uniforms.uDistance = distanceOf(this.getBlur());
    const strength = finder.strength(
      filterManager,
      input,
      this.getBlur(),
      this.uniforms.uniforms.uOrigin as Point,
      last,
    );
    const textures: Record<string, Texture> = { uStrength: strength };
    if (!this.isSoft()) {
      const lines = finder.lines(filterManager, input, strength, this.getThreshold());
      textures.uLines = lines;
      this.uniforms.uniforms.uCell = cellOf(thickness);
      textures.uNearest = finder.nearest(filterManager, lines, thickness);
    }
    for (const name in textures) this.shader.resources[name] = textures[name]!.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    for (const name in textures) {
      this.shader.resources[name] = Texture.EMPTY.source;
      TexturePool.returnTexture(textures[name]!);
    }
  }

  unbind(): void {
    super.unbind();
    this.finder.destroy();
  }
}
