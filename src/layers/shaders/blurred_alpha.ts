import {
  Filter,
  type FilterSystem,
  type Point,
  type Texture,
  TexturePool,
  UniformGroup,
} from "pixi.js";
import fragment from "./blurred_alpha.frag?raw";
import vertex from "./blurred_alpha.vert?raw";

// Also in the shader.
const MOST_SAMPLES = 17;
/** Up to so many samples to each side, the blur works with every pixel. Beyond that, a smaller picture is as smooth. */
const MOST_AT_FULL_SIZE = 8.5;

/**
 * The shape of a picture, blurred: how opaque it is on average around each pixel. It is drawn smaller the wider the blur
 * is, then blurred across and down, so a wide one takes no longer than a narrow one: at most 20 looks at the picture for
 * each pixel, whatever the radius.
 */
export class BlurredAlpha {
  private uniforms = new UniformGroup({
    uStep: { value: [0, 0], type: "vec2<f32>" },
    uSamples: { value: 1, type: "f32" },
    uMargin: { value: [0, 0], type: "vec2<f32>" },
  });
  private filter = Filter.from({
    gl: { vertex, fragment },
    resources: { uniforms: this.uniforms },
  });

  /**
   * The colours of what it gives are black, and its alpha is the blurred one, so many pixels to the left of `input` and
   * above it too as `margin` says. The pixels of a smaller picture are counted from `origin`, or they would show when
   * `input` moves. Give the texture back to the `TexturePool`. A radius of 0 blurs nothing.
   */
  draw(
    filterManager: FilterSystem,
    input: Texture,
    radius: number,
    origin: Point,
  ): { texture: Texture; margin: [x: number, y: number] } {
    const reach = radius + 1;
    let smaller = 1;
    if (reach > MOST_AT_FULL_SIZE) {
      smaller = 2;
      while (reach / smaller > MOST_SAMPLES) smaller *= 2;
    }
    // Drawing it smaller, and larger again, blurs it a little already. This leaves out as much.
    const samples =
      smaller === 1
        ? reach
        : Math.sqrt((reach / smaller) ** 2 - 2.25 + 0.75 / smaller ** 2);

    // One more, so that the outermost pixels are always transparent.
    const least = Math.ceil(reach) + smaller;
    const before = (start: number) =>
      Math.ceil((least + start) / smaller) * smaller - start;
    const margin: [number, number] = [before(origin.x), before(origin.y)];
    const whole = (size: number) => Math.ceil(size / smaller) * smaller;
    const width = whole(margin[0] + input.frame.width + least);
    const height = whole(margin[1] + input.frame.height + least);

    let texture = input;
    let around: number[] = margin;
    const next = (scale: number, x: number, y: number, count: number) => {
      // PixiJS 8.21 changed how a texture of another size is asked for, and this works before and after.
      const drawn = TexturePool.getSameSizeTexture({
        width,
        height,
        source: { _resolution: 1 / scale },
      } as Texture);
      const { uniforms } = this.uniforms;
      const { source } = texture;
      uniforms.uStep = [x / source.pixelWidth, y / source.pixelHeight];
      uniforms.uSamples = count;
      uniforms.uMargin = around;
      filterManager.applyFilter(this.filter, texture, drawn, true);
      if (texture !== input) TexturePool.returnTexture(texture);
      texture = drawn;
      around = [0, 0];
    };
    for (let scale = 2; scale <= smaller; scale *= 2) next(scale, 0, 0, 1);
    if (samples > 1 || smaller === 1) next(smaller, 1, 0, samples);
    if (samples > 1) next(smaller, 0, 1, samples);
    return { texture, margin };
  }

  destroy(): void {
    this.filter.destroy();
  }
}
