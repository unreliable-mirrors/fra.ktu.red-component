import {
  Filter,
  type FilterSystem,
  type Point,
  type Texture,
  TexturePool,
  TexturePoolClass,
  type TextureSource,
  UniformGroup,
  type WebGLRenderer,
} from "pixi.js";
import blurring from "./blurring.frag?raw";
import fragment from "./blurred.frag?raw";
import vertex from "./blurred.vert?raw";
import place from "./place.frag?raw";

type Way = {
  /** Up to so many pixels to each side, the blur works with every pixel. Beyond that, a smaller picture is as smooth. */
  mostAtFullSize: number;
  /** In a smaller picture. The shader has at most 17. */
  mostSamples: number;
  /** How many times smaller the picture gets in one step. */
  step: number;
  /** How much enlarging it again blurs it, in pixels of the smaller picture, squared. */
  enlarging: number;
};

/** For whoever reads the blurred picture as it is, so that the graphics card mixes four pixels. */
const READ_AS_IT_IS: Way = { mostAtFullSize: 8.5, mostSamples: 17, step: 2, enlarging: 1 / 6 };
/** For whoever reads it with `blurred_picture.frag`. That is smoother, so it can be smaller, which is faster. */
const READ_SMOOTHLY: Way = { mostAtFullSize: 0, mostSamples: 12, step: 4, enlarging: 1 / 3 };

/** The middles of the last pixels on the left, at the top, on the right and at the bottom, in pixels of a picture. */
export type LastPixels = [left: number, top: number, right: number, bottom: number];

/** For so small a radius, `blurredAt` in `blurred_picture.frag` works a blur out by itself. */
export const isNarrow = (radius: number): boolean => radius <= 4;

/** As places in a texture, for a shader. */
export const toLastPlaces = (last: LastPixels, { width, height }: TextureSource): number[] =>
  last.map((end, i) =>
    Number.isFinite(end) ? end / (i % 2 === 0 ? width : height) : Math.sign(end) * FAR,
  );

/** Like the `TexturePool`, but its textures are far finer than the 256 steps of 8 bits. */
const FINE_POOL = new TexturePoolClass({ format: "rgba16float" });

const NO_LAST_PIXELS: LastPixels = [-Infinity, -Infinity, Infinity, Infinity];
/** Further away than any pixel, for a shader. */
const FAR = 1e6;

/**
 * A picture, blurred: the colours and the alpha around each pixel, on average. It is drawn smaller the wider the blur is,
 * then blurred across and down, so a wide one takes no longer than a narrow one, whatever the radius.
 */
export class Blurred {
  private uniforms = new UniformGroup({
    uStep: { value: [0, 0], type: "vec2<f32>" },
    uSamples: { value: 1, type: "f32" },
    uMargin: { value: [0, 0], type: "vec2<f32>" },
    uLast: { value: [-FAR, -FAR, FAR, FAR], type: "vec4<f32>" },
  });
  private filter = Filter.from({
    gl: { vertex, fragment: place + blurring + fragment },
    resources: { uniforms: this.uniforms },
  });

  /**
   * What it gives begins so many pixels to the left of `input` and above it as `margin` says. The pixels of a smaller
   * picture are counted from `origin`, or they would show when `input` moves. Give the texture back to the `TexturePool`. A radius of 0 blurs nothing.
   *
   * There is nothing beyond the edges of `input`. But where `last` names a last pixel, that one goes on forever instead of
   * whatever is beyond it, so that nothing fades there. With `within`, only what lies within `input` is blurred right, which
   * is less work, and it has to be read with `blurred_picture.frag`: `size` is that of its pixels. A narrow blur has
   * no need of it.
   *
   * With `fine`, it is drawn in floats, if the graphics card can, for whoever enlarges small differences. Give the texture back
   * to the `pool` that it is from.
   */
  draw(
    filterManager: FilterSystem,
    input: Texture,
    radius: number,
    origin: Point,
    {
      last = NO_LAST_PIXELS,
      within = false,
      fine = false,
    }: { last?: LastPixels; within?: boolean; fine?: boolean } = {},
  ): { texture: Texture; margin: [x: number, y: number]; size: number; pool: TexturePoolClass } {
    const { gl } = filterManager.renderer as WebGLRenderer;
    const pool = fine && gl.getExtension("EXT_color_buffer_float") ? FINE_POOL : TexturePool;
    const { mostAtFullSize, mostSamples, step, enlarging } = within
      ? READ_SMOOTHLY
      : READ_AS_IT_IS;
    const reach = radius + 1;
    let smaller = 1;
    if (reach > mostAtFullSize) {
      smaller = 2;
      while (reach / smaller > mostSamples) smaller *= 2;
    }
    // Drawing it smaller, and larger again, blurs it a little already. This leaves out as much.
    const samples =
      smaller === 1
        ? reach
        : Math.sqrt(
            (reach / smaller) ** 2 - 9 * enlarging - 0.75 + 0.75 / smaller ** 2,
          );

    // One more, so that the outermost pixels are always transparent.
    const least = within ? 2 * smaller : Math.ceil(reach) + smaller;
    const upTo = (start: number) =>
      Math.ceil((least + start) / smaller) * smaller - start;
    const margin: [number, number] = [upTo(origin.x), upTo(origin.y)];
    const whole = (size: number) => Math.ceil(size / smaller) * smaller;
    const width = whole(margin[0] + input.frame.width + least);
    const height = whole(margin[1] + input.frame.height + least);

    let texture = input;
    let before: number[] = margin;
    const next = (scale: number, x: number, y: number, count: number) => {
      // PixiJS 8.21 changed how a texture of another size is asked for, and this works before and after.
      const drawn = pool.getSameSizeTexture({
        width,
        height,
        source: { _resolution: 1 / scale },
      } as Texture);
      const { uniforms } = this.uniforms;
      const { source } = texture;
      uniforms.uStep = [x / source.pixelWidth, y / source.pixelHeight];
      uniforms.uSamples = count;
      uniforms.uMargin = before;
      // Once it is drawn smaller, the outermost pixels are what goes on.
      const half = 0.5 / source._resolution;
      const ends =
        texture === input
          ? last
          : ([half, half, width - half, height - half].map((end, i) =>
              Number.isFinite(last[i]) ? end : last[i]!,
            ) as LastPixels);
      uniforms.uLast = toLastPlaces(ends, source);
      filterManager.applyFilter(this.filter, texture, drawn, true);
      if (texture !== input) pool.returnTexture(texture);
      texture = drawn;
      before = [0, 0];
    };
    for (let scale = 1; scale < smaller; ) {
      const times = Math.min(step, smaller / scale);
      scale *= times;
      // Four looks, each at the middle of four pixels, or one.
      if (times === 4) next(scale, 1, 1, 0);
      else next(scale, 0, 0, 1);
    }
    if (samples > 1 || smaller === 1) next(smaller, 1, 0, samples);
    if (samples > 1) next(smaller, 0, 1, samples);
    return { texture, margin, size: smaller, pool };
  }

  destroy(): void {
    this.filter.destroy();
  }
}
