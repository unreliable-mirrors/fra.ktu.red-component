import {
  type Application,
  Bounds,
  Filter,
  type FilterSystem,
  type Point,
  type RenderSurface,
  Texture,
  TexturePool,
  type TextureSource,
  UniformGroup,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { DataStore } from "../../../ktu/ui/core/data_store.js";
import vertex from "../blurred.vert?raw";
import noise from "../noise.frag?raw";
import premultiplied from "../premultiplied.frag?raw";
import { ROUNDING, ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import { between } from "../shape_behind_shader.js";
import fragment from "./drip_shader.frag?raw";
import melting from "./melting.frag?raw";
import search from "./drip_search.frag?raw";

export type DripShaderState = ShaderLayerState & {
  /** How bright something is that melts, from 0 to 1. */
  threshold: number;
  /** How far the longest drip runs, in pixels. At 0 nothing melts. */
  length: number;
  /** How wide a drip is at most, in pixels. 1 gives fine threads. */
  columnWidth: number;
  /** From a clean curtain at 0, as every drip is as long, to ragged drips at 1. */
  unevenness: number;
  /** Where the drips run to, in degrees, clockwise as a layer turns: 0 is to the right, and 90 is down. */
  angle: number;
  /** What is darker than the threshold melts, instead of what is brighter. */
  meltDark: boolean;
};

/** It makes the picture larger that is drawn, so there has to be an end. */
const LONGEST = 1000;
const WIDEST = 1000;
/** Columns that are narrower have no shape. */
const THREADS = 5;
/** In one drawing. The shader has as many. */
const MOST_LOOKS = 8;

const bounds = new Bounds();

export class DripShader extends ShaderLayer {
  declare _state: DripShaderState;
  fragment: string = noise + melting + fragment;
  private search!: { filter: Filter; uniforms: UniformGroup };

  static getDefaultState(sceneStateId: string): DripShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "drip",
      name: "drip_" + getCount(sceneStateId),
      threshold: 0.6,
      length: 160,
      columnWidth: 14,
      unevenness: 0.8,
      angle: 90,
      meltDark: false,
    };
  }

  buildShader(): void {
    super.buildShader();
    const uniforms = new UniformGroup({
      uDirection: { value: [0, 1], type: "vec2<f32>" },
      uStart: { value: [0, 0], type: "vec2<f32>" },
      uOrigin: { value: [0, 0], type: "vec2<f32>" },
      uFrame: { value: [1, 1], type: "vec2<f32>" },
      uMargin: { value: [0, 0], type: "vec2<f32>" },
      uThreshold: { value: 0, type: "f32" },
      uMeltDark: { value: 0, type: "i32" },
      uBeside: { value: 0, type: "f32" },
      uThin: { value: 0, type: "i32" },
      uStep: { value: 0, type: "i32" },
      uLooks: { value: 1, type: "i32" },
    });
    const filter = Filter.from({
      gl: { vertex, fragment: premultiplied + melting + search },
      resources: { uniforms },
    });
    this.search = { filter, uniforms };
    // PixiJS asks for it each time it draws, and only then is the place of the layer up to date.
    Object.defineProperty(this.shader, "padding", {
      get: () => this.getRoom(),
    });
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uFound: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uStart: { value: [0, 0], type: "vec2<f32>" },
      uFrame: { value: [1, 1], type: "vec2<f32>" },
      uDirection: { value: this.getDirection(), type: "vec2<f32>" },
      uThreshold: { value: this.getFieldValue("threshold"), type: "f32" },
      uMeltDark: { value: this.getFieldBoolean("meltDark") ? 1 : 0, type: "i32" },
      uLength: { value: this.getLength(), type: "f32" },
      uColumnWidth: { value: this.getColumnWidth(), type: "f32" },
      uUnevenness: { value: this.getUnevenness(), type: "f32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const { uniforms } = this.uniforms;
    uniforms.uDirection = this.getDirection();
    uniforms.uThreshold = this.getFieldValue("threshold");
    uniforms.uMeltDark = this.getFieldBoolean("meltDark") ? 1 : 0;
    uniforms.uLength = this.getLength();
    uniforms.uColumnWidth = this.getColumnWidth();
    uniforms.uUnevenness = this.getUnevenness();
  }

  private getLength(): number {
    return between(0, this.getFieldValue("length"), LONGEST);
  }

  private getColumnWidth(): number {
    return between(1, Math.abs(this.getFieldValue("columnWidth")), WIDEST);
  }

  private getUnevenness(): number {
    return between(0, this.getFieldValue("unevenness"), 1);
  }

  /** Straight down is exactly that, so that a column of pixels stays one. */
  private getDirection(): [x: number, y: number] {
    const angle = (((this.getFieldValue("angle") || 0) % 360) * Math.PI) / 180;
    const exactly = (value: number) =>
      Math.abs(value - Math.round(value)) < 1e-9 ? Math.round(value) : value;
    return [exactly(Math.cos(angle)), exactly(Math.sin(angle))];
  }

  /**
   * How far around the picture is drawn too. The drips run past the edge that they run to, and what is beyond the edge of the
   * scene on the other side runs into it. What fits the scene exactly needs none.
   */
  private getRoom(): number {
    const length = this.getLength();
    if (length === 0) return 0;
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    const { minX, minY, maxX, maxY } = this.getBounds(bounds);
    const [x, y] = this.getDirection();
    // From an edge to that of the scene, and how far the drips run out over it.
    const sides = [
      [minX, -x],
      [minY, -y],
      [canvas.width - maxX, x],
      [canvas.height - maxY, y],
    ] as const;
    return Math.ceil(
      Math.max(
        0,
        ...sides.map(([distance, out]) =>
          Math.min(
            Math.abs(distance) - ROUNDING,
            Math.max(distance > 0 ? out : -out, 0) * length + 1,
          ),
        ),
      ),
    );
  }

  /** How far above each pixel something melts. Give the texture back to the `TexturePool`. */
  private find(filterManager: FilterSystem, input: Texture): Texture {
    const { width, height } = input.frame;
    const { x: originX, y: originY } = this.uniforms.uniforms.uOrigin as Point;
    const [x, y] = this.getDirection();
    const corners = [
      [0, 0],
      [width, 0],
      [0, height],
      [width, height],
    ].map(([left, top]) => [left! - originX, top! - originY] as const);
    const across = corners.map(([left, top]) => left * y - top * x);
    const along = corners.map(([left, top]) => left * x + top * y);
    const start = [across, along].map((all) => Math.floor(Math.min(...all) + ROUNDING));
    const [columns, rows] = [across, along].map(
      (all, i) => Math.ceil(Math.max(...all) - ROUNDING) - start[i]!,
    );

    const { uniforms } = this.search.uniforms;
    for (const name of ["uDirection", "uThreshold", "uMeltDark"]) {
      uniforms[name] = this.uniforms.uniforms[name];
    }
    uniforms.uThin = this.getColumnWidth() < THREADS || this.getUnevenness() === 0 ? 1 : 0;
    uniforms.uBeside = 2 * this.getColumnWidth();
    uniforms.uOrigin = [originX, originY];
    this.uniforms.uniforms.uStart = uniforms.uStart = start;
    this.uniforms.uniforms.uFrame = uniforms.uFrame = [width, height];

    let texture = input;
    // The shader has to know of what is a little further away too.
    const reach = this.getLength() + 4 * this.getColumnWidth() + 2;
    for (let step = 0, found = 0; found < reach; ) {
      const looks = Math.min(Math.ceil(reach / (step || 1)), MOST_LOOKS);
      uniforms.uStep = step;
      uniforms.uLooks = looks;
      // As in `Blurred`: this works in every version of PixiJS 8.
      const drawn = TexturePool.getSameSizeTexture({
        width: columns,
        height: rows,
        source: { _resolution: 1 },
      } as Texture);
      filterManager.applyFilter(this.search.filter, texture, drawn, true);
      if (texture !== input) TexturePool.returnTexture(texture);
      texture = drawn;
      found = (step || 1) * looks;
      step = found;
    }
    return texture;
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    if (this.getLength() === 0) {
      filterManager.applyFilter(this.shader, input, output, clearMode);
      return;
    }
    const texture = this.find(filterManager, input);
    this.shader.resources.uFound = texture.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uFound = Texture.EMPTY.source;
    TexturePool.returnTexture(texture);
  }

  unbind(): void {
    super.unbind();
    this.search.filter.destroy();
  }
}
