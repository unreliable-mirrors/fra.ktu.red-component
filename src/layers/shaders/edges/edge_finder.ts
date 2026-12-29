import {
  Filter,
  type FilterSystem,
  type Point,
  Texture,
  TexturePool,
  type TextureSource,
  UniformGroup,
} from "pixi.js";
import { Blurred, type LastPixels } from "../blurred.js";
import vertex from "../blurred.vert?raw";
import place from "../place.frag?raw";
import premultiplied from "../premultiplied.frag?raw";
import smooth from "../smooth.frag?raw";
import data from "./edge_data.frag?raw";
import lines from "./edge_lines.frag?raw";
import strength from "./edge_strength.frag?raw";
import nearest from "./nearest_line.frag?raw";

/** A pixel can't name a line that is further away than 127 pixels. */
export const MOST_THICKNESS = 200;

/** From so thick on, each four pixels share a line that they know. That is much faster, and nobody can see it. */
const THICK = 8;

/** The middles of the last pixels of a picture. Those that go on forever, in `last`, can be before the end of its texture. */
export const endsOf = ({ frame: { width, height } }: Texture, last: LastPixels): number[] =>
  [0.5, 0.5, width - 0.5, height - 0.5].map((end, i) => (Number.isFinite(last[i]) ? last[i]! : end));

/** How many pixels wide and high the cells are that `nearest` gives. */
export const cellOf = (thickness: number): number => (thickness < THICK ? 1 : 2);

/** The error function, to 4 digits (Abramowitz and Stegun 7.1.27). */
const erf = (x: number): number =>
  1 - 1 / (1 + 0.278393 * x + 0.230389 * x ** 2 + 0.000972 * x ** 3 + 0.078108 * x ** 4) ** 4;

/** How wide a blur that reaches so far is, as a normal distribution. */
const widthOf = (reach: number): number => (reach + 1) / 3;
/** How far to each side it looks for a difference. Further away it would find what doesn't belong to the edge. */
export const distanceOf = (reach: number): number => Math.max(1, widthOf(reach));

/**
 * Finds the edges in a picture, for whatever draws them. First `strength`, then `lines` from that, then `nearest` from
 * those, for lines that are thicker than a pixel. This is Canny's way, made simpler. `edge_data.frag` reads all three. Give each texture back to the `TexturePool`.
 */
export class EdgeFinder {
  private blurred = new Blurred();
  private uniforms = new UniformGroup({
    uMargin: { value: [0, 0], type: "vec2<f32>" },
    uFrame: { value: [1, 1], type: "vec2<f32>" },
    uPlace: { value: [0, 0, 1], type: "vec3<f32>" },
    uEnds: { value: [0, 0, 1, 1], type: "vec4<f32>" },
    uDistance: { value: 1, type: "f32" },
    uFactor: { value: 1, type: "f32" },
    uThreshold: { value: 1, type: "f32" },
    uThickness: { value: 1, type: "f32" },
    uCell: { value: 1, type: "i32" },
    uStep: { value: 1, type: "i32" },
    uFirst: { value: 1, type: "i32" },
  });
  private strengthFilter = this.filterOf(data + premultiplied + place + smooth + strength);
  private linesFilter = this.filterOf(data + lines, { uPicture: Texture.EMPTY.source });
  private nearestFilter = this.filterOf(data + nearest);

  private filterOf(fragment: string, textures: Record<string, TextureSource> = {}): Filter {
    return Filter.from({
      gl: { vertex, fragment },
      resources: { uniforms: this.uniforms, ...textures },
    });
  }

  private draw(
    filterManager: FilterSystem,
    filter: Filter,
    input: Texture,
    cell = 1,
  ): Texture {
    const [width, height] = this.uniforms.uniforms.uFrame as number[];
    // As in `Blurred`: this works in every version of PixiJS 8.
    const drawn = TexturePool.getSameSizeTexture({
      width: Math.ceil(width! / cell),
      height: Math.ceil(height! / cell),
      source: { _resolution: 1 },
    } as Texture);
    filterManager.applyFilter(filter, input, drawn, true);
    return drawn;
  }

  /**
   * How strong the edge is in each pixel, and which way it goes. It is the difference between both sides, up to 1 from black to
   * white, in a picture whose blur reaches so far. See `Blurred` for `origin` and `last`.
   */
  strength(
    filterManager: FilterSystem,
    input: Texture,
    reach: number,
    origin: Point,
    last: LastPixels,
  ): Texture {
    const { uniforms } = this.uniforms;
    const { width, height } = input.frame;
    const { texture, margin, size } = this.blurred.draw(filterManager, input, reach, origin, {
      last,
    });
    uniforms.uFrame = [width, height];
    uniforms.uEnds = endsOf(input, last);
    uniforms.uPlace = [...margin, size];
    uniforms.uDistance = distanceOf(reach);
    uniforms.uFactor = 1 / erf(distanceOf(reach) / (Math.SQRT2 * widthOf(reach)));
    const drawn = this.draw(filterManager, this.strengthFilter, texture);
    TexturePool.returnTexture(texture);
    return drawn;
  }

  /** The pixels of `input` that a line goes through, where an edge is at least as strong as the threshold. */
  lines(
    filterManager: FilterSystem,
    input: Texture,
    strength: Texture,
    threshold: number,
  ): Texture {
    this.uniforms.uniforms.uThreshold = threshold;
    this.linesFilter.resources.uPicture = input.source;
    const drawn = this.draw(filterManager, this.linesFilter, strength);
    this.linesFilter.resources.uPicture = Texture.EMPTY.source;
    return drawn;
  }

  /** For each cell the nearest line, if one that is so thick reaches it. */
  nearest(filterManager: FilterSystem, lines: Texture, thickness: number): Texture {
    const { uniforms } = this.uniforms;
    const cell = cellOf(thickness);
    uniforms.uThickness = thickness;
    uniforms.uCell = cell;
    // Half a pixel more, for its smooth side, and one for where the line is in its pixel.
    const distance = (Math.max(thickness, 1) / 2 + 1.5) / cell;
    let texture = lines;
    let step = 1;
    // Whoever reads it asks the cells beside its own once more.
    while (2 * step < distance) step *= 2;
    for (; step >= 1; step /= 2) {
      uniforms.uStep = step;
      uniforms.uFirst = texture === lines ? 1 : 0;
      const drawn = this.draw(filterManager, this.nearestFilter, texture, cell);
      if (texture !== lines) TexturePool.returnTexture(texture);
      texture = drawn;
    }
    return texture;
  }

  destroy(): void {
    this.blurred.destroy();
    this.strengthFilter.destroy();
    this.linesFilter.destroy();
    this.nearestFilter.destroy();
  }
}
