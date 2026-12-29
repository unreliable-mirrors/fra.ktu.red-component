import {
  Bounds,
  type Filter,
  type FilterSystem,
  type Texture,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { createKeptTexture, type ResultStep } from "../../../helpers/last_result.js";
import { LastResultShader } from "../last_result_shader.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./feedback.frag?raw";

/** What is done to the last result in each step of 1/30 second, before the picture is drawn again. */
export type FeedbackShaderState = ShaderLayerState & {
  /** How large the last result is drawn: above 1 the tunnel comes towards you, and below 1 it goes away. */
  zoom: number;
  /** In degrees, clockwise. */
  turn: number;
  /** In pixels, to the right and down. */
  shiftX: number;
  shiftY: number;
  /** Where the centre is, as for a layer: 0.5 is the middle of the layer or the scene. */
  panX: number;
  panY: number;
  /** How much of the last result stays, from 0 to 0.99. */
  amount: number;
  /** In degrees. */
  hueShift: number;
  /** Whether the last result is in front of the picture. */
  front: boolean;
  /**
   * How much of the last result is seen on the picture itself, from 0 to 1. Behind the picture only what is lighter than it
   * shines through, as nothing would be seen on one that fills the scene.
   */
  through: number;
};

/** With all of it nothing would ever go away. */
const MOST_AMOUNT = 0.99;
const LEAST_ZOOM = 0.01;
const MOST_ZOOM = 100;
/** From here on pixels would be left out, so it takes the average of several. */
const LEAST_SMOOTH_ZOOM = 0.66;
const MOST_PLACES = 4;

const bounds = new Bounds();

const between = (least: number, value: number, most: number): number =>
  Math.min(Math.max(value || 0, least), most);

type Uniforms = {
  uKnown: number;
  uCentre: number[];
  uShift: number[];
  uBack: number[];
  uPlaces: number;
  uAmount: number;
  uHueShift: number;
  uFront: number;
  uThrough: number;
};

export class FeedbackShader extends LastResultShader {
  declare _state: FeedbackShaderState;
  private pass!: Filter;

  static getDefaultState(sceneStateId: string): FeedbackShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "feedback",
      name: "feedback_" + getCount(sceneStateId),
      zoom: 1.03,
      turn: 1,
      shiftX: 0,
      shiftY: 0,
      panX: 0.5,
      panY: 0.5,
      amount: 0.95,
      hueShift: 0,
      front: false,
      through: 1,
    };
  }

  buildShader(): void {
    super.buildShader();
    this.pass = this.createPass(fragment, ["uEarlier"]);
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      ...super.setupUniformValues(),
      uKnown: { value: 0, type: "i32" },
      uCentre: { value: [0, 0], type: "vec2<f32>" },
      uShift: { value: [0, 0], type: "vec2<f32>" },
      uBack: { value: [1, 0], type: "vec2<f32>" },
      uPlaces: { value: 1, type: "i32" },
      uAmount: { value: 0, type: "f32" },
      uHueShift: { value: 0, type: "f32" },
      uFront: { value: 0, type: "i32" },
      uThrough: { value: 1, type: "f32" },
    };
  }

  /** In the scene. That of a layer moves with it. */
  private getCentre(): [x: number, y: number] {
    const [width, height] = this.getSceneSize();
    if (this.isOnScene()) bounds.set(0, 0, width, height);
    else this.getDrawn().getFastGlobalBounds(true, bounds);
    const { minX, minY, maxX, maxY } = bounds;
    return [
      minX + (this.getFieldValue("panX") || 0) * (maxX - minX),
      minY + (this.getFieldValue("panY") || 0) * (maxY - minY),
    ];
  }

  /** A signal can give any number. */
  private setLook(): void {
    const uniforms = this.uniforms.uniforms as Uniforms;
    const zoom = between(LEAST_ZOOM, this.getFieldValue("zoom"), MOST_ZOOM);
    // Less than one turn, as graphics cards are less exact with large ones.
    const turn = (((this.getFieldValue("turn") || 0) % 360) * Math.PI) / 180;
    uniforms.uCentre = this.getCentre();
    uniforms.uShift = [this.getFieldValue("shiftX") || 0, this.getFieldValue("shiftY") || 0];
    // From where something is drawn to where it was.
    uniforms.uBack = [Math.cos(turn) / zoom, Math.sin(turn) / zoom];
    uniforms.uPlaces = zoom > LEAST_SMOOTH_ZOOM ? 1 : Math.min(Math.ceil(1 / zoom), MOST_PLACES);
    uniforms.uAmount = between(0, this.getFieldValue("amount"), MOST_AMOUNT);
    uniforms.uHueShift = (((this.getFieldValue("hueShift") || 0) % 360) + 360) % 360 / 60;
    uniforms.uFront = this.getFieldBoolean("front") ? 1 : 0;
    uniforms.uThrough = between(0, this.getFieldValue("through"), 1);
  }

  protected drawResult(
    filterManager: FilterSystem,
    input: Texture,
    step: ResultStep,
    result: Texture,
    earlier: Texture | undefined,
  ): void {
    const uniforms = this.uniforms.uniforms as Uniforms;
    this.setLook();
    uniforms.uKnown = earlier ? 1 : 0;
    // Steps that weren't drawn are made up for, so that a tunnel is as deep on a slow computer.
    const times = earlier ? Math.max(1, step.steps) : 1;
    const { pixelWidth, pixelHeight, format } = result.source;
    let last = earlier;
    for (let left = times; left > 0; left--) {
      const drawn =
        left % 2 === 1
          ? result
          : step.shared("between", () => createKeptTexture(pixelWidth, pixelHeight, { format }));
      this.drawPass(filterManager, this.pass, input, drawn, { uEarlier: last?.source });
      last = drawn;
    }
  }
}
