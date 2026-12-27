import {
  Bounds,
  Color,
  type FilterSystem,
  Point,
  type Texture,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./moire_shader.frag?raw";

export type MoireShaderState = ShaderLayerState & {
  /** From a few large rings at 0, over many small rings and stars, to grain at 1. */
  detail: number;
  /** Lets the rings run, each in its place. At 1 they are where they were at 0. */
  shift: number;
  /** Of a cell, in pixels. The whole pattern grows with it. */
  size: number;
  /** How many pixels are hit, from 0 to 1. */
  strength: number;
  /** How soft the edges of the rings are, from 0 to 1. */
  softness: number;
  /** Where the middle of the pattern is, as for a layer: 0.5 is the middle of the layer or the scene. */
  panX: number;
  panY: number;
  /** What becomes of the pixels that are hit. */
  mode: "colour" | "transparent" | "displace";
  color: string;
};

const MODES: MoireShaderState["mode"][] = ["colour", "transparent", "displace"];
/** How fast the waves get steeper from the middle outwards, for each cell, with the least and the most detail. */
const FEWEST_WAVES = 0.0002;
const MOST_WAVES = 0.008;
/** The pattern is worked out for this many steps of the detail, and between two of them it goes over from one to the other. */
const LEVELS = 100;
/** A detail such as 0.29 is on its level, although 100 times that is a little less than 29. */
const ROUNDING = 0.000001;

const bounds = new Bounds();

const from0To1 = (value: number): number => Math.min(Math.max(value, 0), 1);

export class MoireShader extends ShaderLayer {
  declare _state: MoireShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): MoireShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "moire",
      name: "moire_" + getCount(sceneStateId),
      detail: 0.5,
      shift: 0,
      size: 2,
      strength: 0.35,
      softness: 0,
      panX: 0.5,
      panY: 0.5,
      mode: "colour",
      color: "#000000",
    };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uWaves: { value: this.getWaves(), type: "vec2<f32>" },
      uBetween: { value: this.getBetween(), type: "f32" },
      uShift: { value: this.getShift(), type: "f32" },
      uCellSize: { value: this.getSize(), type: "f32" },
      uMiddleCell: { value: new Point(), type: "vec2<f32>" },
      uStrength: { value: from0To1(this.getFieldValue("strength")), type: "f32" },
      uSoftness: { value: from0To1(this.getFieldValue("softness")), type: "f32" },
      uMode: { value: this.getMode(), type: "i32" },
      uColor: { value: this.getColor(), type: "vec4<f32>" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uWaves = this.getWaves();
    this.uniforms.uniforms.uBetween = this.getBetween();
    this.uniforms.uniforms.uShift = this.getShift();
    this.uniforms.uniforms.uCellSize = this.getSize();
    this.uniforms.uniforms.uStrength = from0To1(this.getFieldValue("strength"));
    this.uniforms.uniforms.uSoftness = from0To1(this.getFieldValue("softness"));
    this.uniforms.uniforms.uMode = this.getMode();
    this.uniforms.uniforms.uColor = this.getColor();
  }

  /** The detail, counted in levels. */
  private getLevel(): number {
    return from0To1(this.getFieldValue("detail")) * LEVELS + ROUNDING;
  }

  /**
   * At the last level and at the next one. Equal steps of the detail multiply the waves by the same: adding the same would
   * change much at first, and hardly anything later.
   */
  private getWaves(): number[] {
    const last = Math.floor(this.getLevel());
    return [last, last + 1].map(
      (level) => FEWEST_WAVES * (MOST_WAVES / FEWEST_WAVES) ** (level / LEVELS),
    );
  }

  /** How far the detail is from the last level to the next one. */
  private getBetween(): number {
    const between = this.getLevel() % 1;
    return between < 2 * ROUNDING ? 0 : between;
  }

  private getShift(): number {
    const shift = this.getFieldValue("shift");
    return shift - Math.floor(shift);
  }

  /** A signal can give any number, and cells of whole pixels are all equally large. */
  private getSize(): number {
    return Math.max(1, Math.round(this.getFieldValue("size")) || 1);
  }

  private getMode(): number {
    return Math.max(0, MODES.indexOf(this._state.mode));
  }

  private getColor(): number[] {
    const color = new Color(this.getFieldValue("color"));
    return [color.red, color.green, color.blue, color.alpha];
  }

  /** The middle of the pattern is on a whole cell, or it would flicker while it moves. */
  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    const { uMiddleCell, uSize } = this.uniforms.uniforms as {
      uMiddleCell: Point;
      uSize: Point;
    };
    let { x: width, y: height } = uSize;
    if (this.getOwnLayer()) {
      this.getDrawn().getFastGlobalBounds(true, bounds);
      width = Math.round(bounds.width);
      height = Math.round(bounds.height);
    }
    const size = this.getSize();
    uMiddleCell.set(
      Math.round((this.getFieldValue("panX") * width) / size),
      Math.round((this.getFieldValue("panY") * height) / size),
    );
  }
}
