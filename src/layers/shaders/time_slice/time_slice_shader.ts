import {
  Bounds,
  type Filter,
  type FilterSystem,
  Point,
  Rectangle,
  type RenderSurface,
  Texture,
  type TextureSource,
  type UniformData,
  type WebGLRenderer,
} from "pixi.js";
import { EarlierPictures } from "../../../helpers/earlier_pictures.js";
import { getCount } from "../../../helpers/ids.js";
import { createKeptTexture } from "../../../helpers/last_result.js";
import { type PagePlan, PAGES, planPages, SharedTextures } from "../../../helpers/shared_textures.js";
import { type Memory, RememberingShader } from "../remembering_shader.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import shrink from "./shrink.frag?raw";
import fragment from "./time_slice.frag?raw";

export type TimeSliceShaderState = ShaderLayerState & {
  /** How long ago the end was that lags behind the most, in steps of 1/30 second, from 0 to 30. */
  length: number;
  /** Where the past is, in degrees, clockwise as a layer turns: 0 is to the right, and 90 is down. */
  angle: number;
  /**
   * How many pixels show the same moment: slices, or squares if the brightness decides. At 0 the delay grows smoothly, and what
   * is between two steps is mixed from both.
   */
  sliceSize: number;
  /** Whether a place lags behind by where it is, or by how dark it is. */
  delayBy: "position" | "brightness";
};

const LONGEST = 30;
/** One for each step, and one more, as the scene can be drawn between two steps. Also in the shader. */
const MOST_MOMENTS = LONGEST + 1;
/** 134 MB in all, with 4 bytes for each. */
const MOST_PIXELS = 2 ** 25;
/** After as many steps without a drawing it is no movement any more, but another moment. */
const MOST_STEPS_LEFT_OUT = 30;

const CORNER = new Point();
const bounds = new Bounds();

const pageName = (i: number) => "uPage" + i;

const between = (least: number, value: number, most: number): number =>
  Math.min(Math.max(value || 0, least), most);

type Uniforms = {
  uCount: number;
  uMoments: Float32Array;
  uStart: Point;
  uScene: number[];
  uCopySize: number[];
  uResolution: number;
  uLength: number;
  uDirection: number[];
  uWay: number[];
  uSliceSize: number;
  uLastSlice: number;
  uCorner: number[];
  uByBrightness: number;
};

/** Each place shows another moment. The copies have all of the scene, wherever the layer is. */
export class TimeSliceShader extends RememberingShader {
  declare _state: TimeSliceShaderState;
  fragment: string = fragment;
  private earlier!: EarlierPictures;
  private shrink!: Filter;
  private plan!: PagePlan;
  /** What the plan was made for. */
  private plannedFor = "";
  private small: Texture | undefined;

  static getDefaultState(sceneStateId: string): TimeSliceShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "time_slice",
      name: "time_slice_" + getCount(sceneStateId),
      length: 30,
      angle: 90,
      sliceSize: 0,
      delayBy: "position",
    };
  }

  buildShader(): void {
    super.buildShader();
    this.shrink = this.createPass(shrink, []);
  }

  protected createMemory(): Memory {
    this.earlier = new EarlierPictures(this.sceneStateId, () => new SharedTextures(this.plan));
    const clear = () => {
      this.earlier.clear();
      this.small?.destroy(true);
      this.small = undefined;
    };
    return {
      clear,
      destroy: () => {
        clear();
        this.earlier.destroy();
      },
    };
  }

  /** What is kept can be anywhere by now. */
  protected getEarlierPlaces(): Rectangle[] {
    return [new Rectangle(0, 0, ...this.getSceneSize())];
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return Object.fromEntries(
      ["uNow", ...Array.from({ length: PAGES }, (_, i) => pageName(i))].map((name) => [
        name,
        Texture.EMPTY.source,
      ]),
    );
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uUsed: { value: [1, 1], type: "vec2<f32>" },
      uCount: { value: 0, type: "i32" },
      uMoments: {
        value: new Float32Array(4 * MOST_MOMENTS),
        type: "vec4<f32>",
        size: MOST_MOMENTS,
      },
      uStart: { value: new Point(), type: "vec2<f32>" },
      uScene: { value: [1, 1], type: "vec2<f32>" },
      uCopySize: { value: [1, 1], type: "vec2<f32>" },
      uResolution: { value: 1, type: "f32" },
      uLength: { value: 0, type: "f32" },
      uDirection: { value: [0, 1], type: "vec2<f32>" },
      uWay: { value: [0, 1], type: "vec2<f32>" },
      uSliceSize: { value: 0, type: "f32" },
      uLastSlice: { value: 0, type: "f32" },
      uCorner: { value: [0, 0], type: "vec2<f32>" },
      uByBrightness: { value: 0, type: "i32" },
    };
  }

  /** What is seen of the thing that the shader is on, in the scene. */
  private getSeenPlace(): Rectangle {
    const scene = new Rectangle(0, 0, ...this.getSceneSize());
    if (this.isOnScene()) return scene;
    this.getDrawn().getFastGlobalBounds(true, bounds);
    const left = Math.max(bounds.minX, 0);
    const top = Math.max(bounds.minY, 0);
    const width = Math.min(bounds.maxX, scene.width) - left;
    const height = Math.min(bounds.maxY, scene.height) - top;
    // Only its past is seen.
    return width > 0 && height > 0 ? new Rectangle(left, top, width, height) : scene;
  }

  /** A signal can give any number. */
  private setLook(): void {
    const uniforms = this.uniforms.uniforms as Uniforms;
    const angle = (((this.getFieldValue("angle") || 0) % 360) * Math.PI) / 180;
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    const { left, top, width, height } = this.getSeenPlace();
    const middle = (left + width / 2) * x + (top + height / 2) * y;
    // From the middle of the first pixel to that of the last.
    const way = Math.abs(x) * Math.max(width - 1, 0) + Math.abs(y) * Math.max(height - 1, 0);
    const size = Math.max(0, this.getFieldValue("sliceSize") || 0);
    const hasSlices = size >= 1;
    uniforms.uLength = between(0, this.getFieldValue("length"), LONGEST);
    uniforms.uDirection = [x, y];
    uniforms.uWay = [middle - way / 2 - (hasSlices ? 0.5 : 0), way > 0 ? 1 / way : 0];
    uniforms.uSliceSize = size;
    uniforms.uLastSlice = hasSlices ? Math.max(Math.ceil((way + 1) / size - 0.001) - 1, 0) : 0;
    uniforms.uCorner = [left, top];
    uniforms.uByBrightness = this._state.delayBy === "brightness" ? 1 : 0;
  }

  /** Finds out how large the copies are, and frees those of another size. */
  private setPlan({ renderer }: FilterSystem, width: number, height: number): void {
    const plannedFor = `${width}x${height}`;
    if (plannedFor === this.plannedFor) return;
    this.memory.clear();
    this.plannedFor = plannedFor;
    const { gl } = renderer as WebGLRenderer;
    this.plan = planPages(width, height, MOST_PIXELS, gl.getParameter(gl.MAX_TEXTURE_SIZE));
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const uniforms = this.uniforms.uniforms as Uniforms;
    const { resources } = this.shader;
    const { resolution } = input.source;
    const scene = this.getSceneSize();
    this.setPlan(filterManager, Math.ceil(scene[0] * resolution), Math.ceil(scene[1] * resolution));
    const { width, height } = this.plan;
    uniforms.uStart.copyFrom(this.start);
    uniforms.uScene = scene;
    uniforms.uCopySize = [width, height];
    uniforms.uResolution = resolution;
    this.setLook();

    const [last] = this.earlier.getAll();
    const isLongAgo = last !== undefined && last.madeStepsAgo > MOST_STEPS_LEFT_OUT;
    if (this.hasToStartAgain() || isLongAgo) this.earlier.startAgain();
    // Its colours have 8 bits, also when an app keeps floats between shaders: they would take twice as much.
    this.small ??= createKeptTexture(width, height, { scaleMode: "linear" });
    this.drawPass(filterManager, this.shrink, input, this.small, {});
    this.earlier.keep(filterManager, this.small, CORNER, new Rectangle(0, 0, width, height), 1, LONGEST);

    const moments = this.earlier.getAll();
    const pages = [...new Set(moments.map(({ texture }) => texture.source))];
    uniforms.uCount = moments.length;
    moments.forEach(({ texture: { source, frame }, madeStepsAgo, age }, i) => {
      // Slices show whole steps. Otherwise they would change between two of them on a fast screen.
      const stepsAgo = uniforms.uSliceSize >= 1 ? madeStepsAgo : age;
      uniforms.uMoments.set([frame.x, frame.y, pages.indexOf(source), stepsAgo], 4 * i);
    });
    resources.uNow = this.small.source;
    pages.forEach((page, i) => (resources[pageName(i)] = page));

    this.drawAlsoAt(this.getEarlierPlaces(), input);
    filterManager.applyFilter(this.shader, input, output, clearMode);
    // A shader mustn't have a texture that is destroyed.
    resources.uNow = Texture.EMPTY.source;
    pages.forEach((_, i) => (resources[pageName(i)] = Texture.EMPTY.source));
  }
}
