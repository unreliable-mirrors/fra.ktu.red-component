import { Rectangle, Texture, type TEXTURE_FORMATS } from "pixi.js";
import type { PictureStore } from "./earlier_pictures.js";
import { createKeptTexture } from "./last_result.js";

/** A shader can read only a few textures at once, so many copies lie side by side in each. */
export const PAGES = 4;
export const COPIES_PER_PAGE = 8;

export type PagePlan = {
  /** Of one copy, in pixels. */
  width: number;
  height: number;
  /** How the copies lie on a page. */
  columns: number;
  rows: number;
};

/**
 * How large the copies of a picture can be, so that all pages together have at most `mostPixels`, and none is wider or higher
 * than `longestSide`. They are never larger than the picture.
 */
export const planPages = (
  width: number,
  height: number,
  mostPixels: number,
  longestSide: number,
): PagePlan => {
  const plans = [1, 2, 4, 8].map((columns) => {
    const rows = COPIES_PER_PAGE / columns;
    const scale = Math.min(
      1,
      Math.sqrt(mostPixels / (PAGES * COPIES_PER_PAGE * width * height)),
      longestSide / (columns * width),
      longestSide / (rows * height),
    );
    return { columns, rows, scale, side: Math.max(columns * width, rows * height) };
  });
  const [{ columns, rows, scale }] = plans.sort((a, b) => b.scale - a.scale || a.side - b.side) as [
    (typeof plans)[0],
  ];
  // A hair is added, as a scale that fits exactly can come out a little too small.
  const scaled = (side: number) => Math.max(1, Math.floor(side * scale + 1e-6));
  return { width: scaled(width), height: scaled(height), columns, rows };
};

/** Many copies of the same size in a few textures. Each page is made once it is needed. */
export class SharedTextures implements PictureStore {
  readonly pages: Texture[] = [];
  private unused: Texture[] = [];

  constructor(private plan: PagePlan) {}

  find(_width: number, _height: number, format: TEXTURE_FORMATS, old: Texture | undefined): Texture {
    if (old) return old;
    if (this.unused.length === 0) this.addPage(format);
    return this.unused.pop()!;
  }

  free(texture: Texture): void {
    this.unused.push(texture);
  }

  destroy(): void {
    for (const page of this.pages) page.destroy(true);
    this.pages.length = 0;
    this.unused = [];
  }

  private addPage(format: TEXTURE_FORMATS): void {
    const { width, height, columns, rows } = this.plan;
    const page = createKeptTexture(columns * width, rows * height, { format, scaleMode: "linear" });
    this.pages.push(page);
    for (let i = COPIES_PER_PAGE - 1; i >= 0; i--) {
      const frame = new Rectangle((i % columns) * width, Math.floor(i / columns) * height, width, height);
      this.unused.push(new Texture({ source: page.source, frame }));
    }
  }
}
