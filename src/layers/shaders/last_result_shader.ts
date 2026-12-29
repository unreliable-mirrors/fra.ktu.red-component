import {
  Filter,
  type FilterSystem,
  Point,
  Rectangle,
  type RenderSurface,
  Texture,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { createKeptTexture, LastResult, type ResultStep } from "../../helpers/last_result.js";
import { DataStore } from "../../ktu/ui/core/data_store.js";
import type { DisplayLayer } from "../display/display_layer.js";
import vertex from "./fill.vert?raw";
import fragment from "./last_result.frag?raw";
import { RememberingShader } from "./remembering_shader.js";

const RESULT = "result";

type Uniforms = {
  uUsed: number[];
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
  private passes: Filter[] = [];
  /** The true picture is to be seen at once. */
  private startsAgain = false;
  /** The layers whose picture was there already. */
  private arrived = new Set<number>();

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

  /** The true picture is seen at once, and it goes on from there. */
  reTime(): void {
    super.reTime();
    this.startsAgain = true;
  }

  protected getSceneSize(): [width: number, height: number] {
    const store = DataStore.getInstance();
    return [
      store.getStore(this.sceneStateId + ".width"),
      store.getStore(this.sceneStateId + ".height"),
    ];
  }

  /** For drawing into a texture. The code counts the pixels that it draws with `gl_FragCoord`, from the upper left corner on. */
  protected createPass(fragment: string, textures: string[]): Filter {
    const pass = Filter.from({
      gl: { vertex, fragment },
      resources: {
        uniforms: this.uniforms,
        ...Object.fromEntries(textures.map((name) => [name, Texture.EMPTY.source])),
      },
    });
    this.passes.push(pass);
    return pass;
  }

  /** Draws as many pixels of `drawn` as `used` says, or all. */
  protected drawPass(
    filterManager: FilterSystem,
    pass: Filter,
    input: Texture,
    drawn: Texture,
    textures: Record<string, TextureSource | undefined>,
    used: number[] = [drawn.width, drawn.height],
  ): void {
    (this.uniforms.uniforms as Uniforms).uUsed = used;
    for (const name in textures) {
      pass.resources[name] = textures[name] ?? Texture.EMPTY.source;
    }
    filterManager.applyFilter(pass, input, drawn, true);
    // A shader mustn't have a texture that is destroyed.
    for (const name in textures) pass.resources[name] = Texture.EMPTY.source;
  }

  /** Whether the picture of a layer is there only now. Until then nothing was seen of it, and the result can't know it. */
  private somethingArrived(): boolean {
    const own = this.getOwnLayer();
    const layers: DisplayLayer[] = own
      ? [own]
      : (DataStore.getInstance().getStore("instances." + this.sceneStateId + ".layers") ?? []);
    const before = this.arrived;
    this.arrived = new Set(
      layers
        .filter(
          ({ id, mainSprite }) =>
            before.has(id) || (mainSprite && mainSprite.texture !== Texture.EMPTY && mainSprite.texture.width > 0),
        )
        .map(({ id }) => id),
    );
    return [...this.arrived].some((id) => !before.has(id));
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

    const startsAgain = this.somethingArrived() || this.startsAgain;
    this.startsAgain = false;
    this.memory.draw(startsAgain, (step) => {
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

  unbind(): void {
    super.unbind();
    for (const pass of this.passes) pass.destroy();
    this.passes = [];
  }
}
