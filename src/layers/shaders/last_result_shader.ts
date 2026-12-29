import {
  type FilterSystem,
  Point,
  Rectangle,
  type RenderSurface,
  Texture,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { createKeptTexture, LastResult, type ResultStep } from "../../helpers/last_result.js";
import fragment from "./last_result.frag?raw";
import { RememberingShader } from "./remembering_shader.js";

const RESULT = "result";

type Uniforms = {
  uStart: Point;
  uScene: number[];
  uResolution: number;
};

/**
 * A shader that draws its result from its own last one, in steps of 1/30 second of the scene's time. The result is as large as
 * the scene, wherever the layer is, and this shows it.
 */
export abstract class LastResultShader extends RememberingShader {
  fragment: string = fragment;
  declare protected memory: LastResult;

  /** Draws the result of this step into `result`. Without `earlier` it is the first one, and has to be the true picture. */
  protected abstract drawResult(
    filterManager: FilterSystem,
    input: Texture,
    step: ResultStep,
    result: Texture,
    earlier: Texture | undefined,
  ): void;

  protected createMemory(): LastResult {
    return new LastResult(this.sceneStateId);
  }

  /** What is kept can be anywhere by now. */
  protected getEarlierPlaces(): Rectangle[] {
    return [new Rectangle(0, 0, ...this.getSceneSize())];
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uKept: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uUsed: { value: [1, 1], type: "vec2<f32>" },
      uStart: { value: new Point(), type: "vec2<f32>" },
      uScene: { value: [1, 1], type: "vec2<f32>" },
      uResolution: { value: 1, type: "f32" },
    };
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const uniforms = this.uniforms.uniforms as Uniforms;
    const { resolution, format } = input.source;
    const scene = this.getSceneSize();
    uniforms.uStart.copyFrom(this.start);
    uniforms.uScene = scene;
    uniforms.uResolution = resolution;

    this.memory.draw(this.hasToStartAgain(), (step) => {
      // It has the format of the input, so nothing is rounded.
      const [width, height] = scene.map((side) => Math.ceil(side * resolution)) as [number, number];
      const result = step.now(
        RESULT,
        () => createKeptTexture(width, height, { format }),
        ({ source }) =>
          source.format === format && source.pixelWidth === width && source.pixelHeight === height,
      );
      this.drawResult(filterManager, input, step, result, step.earlier(RESULT));
    });

    this.drawAlsoAt(this.getEarlierPlaces(), input);
    const { resources } = this.shader;
    resources.uKept = this.memory.get(RESULT)!.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    // A shader mustn't have a texture that is destroyed.
    resources.uKept = Texture.EMPTY.source;
  }
}
