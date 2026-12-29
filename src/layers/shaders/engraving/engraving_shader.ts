import {
  Color,
  type FilterSystem,
  Point,
  type RenderSurface,
  Texture,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { BlurringShader } from "../blurring_shader.js";
import blurring from "../blurring.frag?raw";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between } from "../shape_behind_shader.js";
import smooth from "../smooth.frag?raw";
import fragment from "./engraving_shader.frag?raw";

export type EngravingShaderState = ShaderLayerState & {
  /** From the middle of a line to that of the next one, in pixels. */
  spacing: number;
  /** Of the lines, in degrees. At 0 they are level. */
  angle: number;
  /** How far the lines bend with what is light and dark. At 0 they are straight, and below 0 they bend the other way. */
  curve: number;
  /** How fast the lines swell. At 1 they cover as much as the picture is dark, and with more there is less in between. */
  contrast: number;
  /** Darker parts get a second set of lines, across the first. */
  crossLines: boolean;
  /** How dark it has to be for those, from 0 to 1, which is black. */
  crossThreshold: number;
  /** Of the ink. */
  color: string;
  /** The ink has the colours of the picture, a little deeper, instead of `color`. */
  pictureColors: boolean;
  paperColor: string;
  /** There is no paper, only the ink. */
  transparent: boolean;
};

const MOST_SPACING = 1000;
const MOST_CURVE = 4;
const MOST_CONTRAST = 20;
/** The lines bend with shapes of about so many lines. So noise and hard edges don't break them. */
const BENDING_REACH = 10;
/** In pixels. `Blurred` can't draw a narrower one for `smooth.frag`, and the scene is almost one colour with the most. */
const LEAST_REACH = 8;
const MOST_REACH = 1000;
/** As a part of that reach: how far a line moves from black to white. Up to a curve of 1, lines never fold back. */
const BEND = 0.75;
/** What is finer than this part of the spacing doesn't make the edges of a line rough. */
const SWELLING_REACH = 0.4;
/** Close to an angle that engravers use, as squares would look like a net. */
const CROSS_ANGLE = 62;

export class EngravingShader extends BlurringShader {
  declare _state: EngravingShaderState;
  fragment: string = blurring + smooth + fragment;

  static getDefaultState(sceneStateId: string): EngravingShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "engraving",
      name: "engraving_" + getCount(sceneStateId),
      spacing: 7,
      angle: -25,
      curve: 1,
      contrast: 1.2,
      crossLines: true,
      crossThreshold: 0.55,
      color: "#000000",
      pictureColors: false,
      paperColor: "#ffffff",
      transparent: false,
    };
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uShapes: Texture.EMPTY.source, uFine: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uMiddle: { value: new Point(), type: "vec2<f32>" },
      uShapesPlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uFinePlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uAcross: { value: [0, 0, 0, 0], type: "vec4<f32>" },
      uBend: { value: 0, type: "f32" },
      uContrast: { value: 1, type: "f32" },
      uCrossThreshold: { value: 1, type: "f32" },
      uInk: { value: [0, 0, 0], type: "vec3<f32>" },
      uPaper: { value: [1, 1, 1], type: "vec3<f32>" },
      uPictureColors: { value: 0, type: "i32" },
      uTransparent: { value: 0, type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const { uniforms } = this.uniforms;
    const spacing = this.getSpacing();
    // One step across the lines of each set, counted in lines.
    const across = (degrees: number): number[] => {
      const angle = (degrees * Math.PI) / 180;
      return [-Math.sin(angle) / spacing, Math.cos(angle) / spacing];
    };
    const angle = Number(this.getFieldValue("angle")) || 0;
    uniforms.uAcross = [...across(angle), ...across(angle + CROSS_ANGLE)];
    uniforms.uBend = (this.getCurve() * BEND * this.getBendingReach()) / spacing;
    uniforms.uContrast = between(0, this.getFieldValue("contrast"), MOST_CONTRAST);
    uniforms.uCrossThreshold = this.getFieldBoolean("crossLines")
      ? between(0, this.getFieldValue("crossThreshold"), 1)
      : 1;
    uniforms.uInk = this.getColor("color");
    uniforms.uPaper = this.getColor("paperColor");
    uniforms.uPictureColors = this.getFieldBoolean("pictureColors") ? 1 : 0;
    uniforms.uTransparent = this.getFieldBoolean("transparent") ? 1 : 0;
  }

  bind(): void {
    super.bind();
    this.updateUniforms();
  }

  private getColor(field: "color" | "paperColor"): number[] {
    const { red, green, blue } = new Color(this.getFieldValue(field));
    return [red, green, blue];
  }

  /** As `sizeFrom` in `place.frag`, and lines closer than a pixel are all one grey. */
  private getSpacing(): number {
    return between(1, Math.abs(this.getFieldValue("spacing")), MOST_SPACING);
  }

  private getCurve(): number {
    return between(-MOST_CURVE, this.getFieldValue("curve"), MOST_CURVE);
  }

  private getBendingReach(): number {
    return between(LEAST_REACH, this.getSpacing() * BENDING_REACH, MOST_REACH);
  }

  protected getShapeReach(): number {
    return 0;
  }

  /** So that the lines don't change as part of the layer leaves the scene. */
  protected getMostReach(): number {
    const spacing = this.getSpacing();
    return this.getCurve() === 0 ? spacing * SWELLING_REACH : this.getBendingReach();
  }

  /** The lines are counted from the middle of the layer or the scene, also where part of it is outside the scene. */
  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    const middle = this.uniforms.uniforms.uMiddle as Point;
    this.getMiddle(middle);
    middle.set(middle.x - this.start.x, middle.y - this.start.y);
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { uniforms } = this.uniforms;
    const { resources } = this.shader;
    const origin = uniforms.uOrigin as Point;
    const fine = this.blurred.draw(
      filterManager,
      input,
      this.getSpacing() * SWELLING_REACH,
      origin,
    );
    uniforms.uFinePlace = [...fine.margin, fine.size];
    resources.uFine = fine.texture.source;
    const shapes =
      uniforms.uBend === 0
        ? undefined
        : this.blurred.draw(filterManager, input, this.getBendingReach(), origin, {
            within: true,
            // Of 256 steps from black to white, each would move a line by a visible part of a pixel.
            fine: true,
          });
    if (shapes) {
      uniforms.uShapesPlace = [...shapes.margin, shapes.size];
      resources.uShapes = shapes.texture.source;
    }
    filterManager.applyFilter(this.shader, input, output, clearMode);
    resources.uFine = resources.uShapes = Texture.EMPTY.source;
    fine.pool.returnTexture(fine.texture);
    shapes?.pool.returnTexture(shapes.texture);
  }
}
