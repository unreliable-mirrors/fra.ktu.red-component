import {
  type Application,
  Bounds,
  type FilterSystem,
  type Texture,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import { ROUNDING, ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between } from "../shape_behind_shader.js";
import fragment from "./anaglyph_shader.frag?raw";

export type AnaglyphShaderState = ShaderLayerState & {
  /** How far red moves to the right and cyan to the left, in pixels. Below 0 it is the other way round. */
  pixelSize: number;
};

/** It makes the picture larger that is drawn, so there has to be an end. */
const MOST_ROOM = 500;

const bounds = new Bounds();

export class AnaglyphShader extends ShaderLayer {
  declare _state: AnaglyphShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): AnaglyphShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "anaglyph",
      name: "anaglyph_" + getCount(sceneStateId),
      pixelSize: 10,
    };
  }

  constructor(sceneStateId: string, state: AnaglyphShaderState, owner: string) {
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
    return {
      uPixelSize: { value: this.getFieldValue("pixelSize"), type: "f32" },
      uCopied: { value: new Float32Array(2), type: "vec2<f32>" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uPixelSize = this.getFieldValue("pixelSize");
  }

  private getSceneWidth(): number {
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    return canvas.width;
  }

  /**
   * How far around the picture is drawn too. The copies go past its sides, and those of what is beyond the sides of the
   * scene reach into it. It is never more than there is on either side, so what is as wide as the scene needs none.
   */
  private getRoom(): number {
    const { minX, maxX } = this.getBounds(bounds);
    const most = Math.max(
      Math.abs(minX),
      Math.abs(this.getSceneWidth() - maxX),
    );
    const size = Math.abs(this.getFieldValue("pixelSize"));
    return Math.ceil(between(0, size, Math.min(most - ROUNDING, MOST_ROOM)));
  }

  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    const { minX, maxX } = this.getBounds(bounds);
    const { width } = input.frame;
    const left = Math.floor(minX + ROUNDING);
    const right = Math.ceil(maxX - ROUNDING);
    // Nobody sees that a picture ends at a side of the scene or beyond it, so there its last pixels go on. Elsewhere there is
    // nothing beside it.
    const first = left <= 0 ? left - this.start.x : 0;
    const last = right >= this.getSceneWidth() ? right - this.start.x : width;
    this.uniforms.uniforms.uCopied = [
      Math.max(first, 0) + 0.5,
      Math.min(last, width) - 0.5,
    ];
  }
}
