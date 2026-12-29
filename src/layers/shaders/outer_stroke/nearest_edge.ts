import {
  Filter,
  type FilterSystem,
  type Point,
  type Texture,
  TexturePool,
  UniformGroup,
} from "pixi.js";
import place from "../place.frag?raw";
import edge from "./edge.frag?raw";
import fragment from "./nearest_edge.frag?raw";
import vertex from "./nearest_edge.vert?raw";

const SMALLEST_CELL = 2;
/** From so many pixels on, cells have 4, 8 and 16 pixels. That is fewer rounds, but more to look at around the end of a stroke. */
const LARGER_CELLS = [32, 500, 1000];
/** A cell can't name one that is further away than 127 cells. */
export const MOST_DISTANCE = 2000;

/**
 * Where the nearest edge of a shape is, for all that is at most so far from it. The picture is divided into cells, and each
 * begins with a pixel at the edge in it, if there is one. Then it asks cells that are further away, then nearer ones, which
 * they know, and keeps the nearest ("jump flooding"). Twice as far takes only one round more, or larger cells.
 */
export class NearestEdge {
  private uniforms = new UniformGroup({
    uStep: { value: 0, type: "i32" },
    uCell: { value: 1, type: "i32" },
    uMargin: { value: [0, 0], type: "vec2<i32>" },
    uCells: { value: [1, 1], type: "vec2<i32>" },
    uAlphaThreshold: { value: 0.5, type: "f32" },
  });
  private filter = Filter.from({
    gl: { vertex, fragment: place + edge + fragment },
    resources: { uniforms: this.uniforms },
  });

  /** `edge.frag` reads what it gives. The cells are counted from `origin`, or they would show when `input` moves. */
  draw(
    filterManager: FilterSystem,
    input: Texture,
    distance: number,
    alphaThreshold: number,
    origin: Point,
  ): { texture: Texture; cell: number; margin: number[]; cells: number[] } {
    const { uniforms } = this.uniforms;
    const cell =
      SMALLEST_CELL * 2 ** LARGER_CELLS.filter((least) => distance >= least).length;
    const margin = [origin.x, origin.y].map(
      (start) => Math.ceil(start / cell) * cell - Math.round(start),
    );
    const { width, height } = input.frame;
    let cells: number[] = [];
    uniforms.uMargin = margin;
    uniforms.uAlphaThreshold = alphaThreshold;

    let texture = input;
    const next = (size: number, step: number) => {
      cells = [width, height].map((side, i) => Math.ceil((side + margin[i]!) / size));
      uniforms.uCell = size;
      uniforms.uCells = cells;

      // PixiJS 8.21 changed how a texture of another size is asked for, and this works before and after.
      const drawn = TexturePool.getSameSizeTexture({
        width: cells[0],
        height: cells[1],
        source: { _resolution: 1 },
      } as Texture);
      uniforms.uStep = step;
      filterManager.applyFilter(this.filter, texture, drawn, true);
      if (texture !== input) TexturePool.returnTexture(texture);
      texture = drawn;
    };
    next(SMALLEST_CELL, 0);
    if (cell > SMALLEST_CELL) next(cell, -cell / SMALLEST_CELL);
    // Whoever reads it asks the cells beside its own once more.
    const furthest = Math.min(Math.ceil((distance + 2) / cell) + 1, Math.max(...cells));
    let step = 1;
    while (2 * step < furthest) step *= 2;
    for (; step >= 1; step /= 2) next(cell, step);
    return { texture, cell, margin, cells };
  }

  destroy(): void {
    this.filter.destroy();
  }
}
