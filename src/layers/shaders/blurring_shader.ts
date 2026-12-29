import { type Application, Bounds, type Texture } from "pixi.js";
import { DataStore } from "../../ktu/ui/core/data_store.js";
import { Blurred, type LastPixels } from "./blurred.js";
import { ROUNDING, ShaderLayer } from "./shader_layer.js";
import { between } from "./shape_behind_shader.js";

/**
 * A radius used to be that of a disc of 65 samples. A blur with a smooth end that reaches so many times as far
 * spreads a picture as much.
 */
const REACH = 1.44;
/** A scene of any size is almost one colour by then. */
const MOST_RADIUS = 2000;
/** So much of what is beyond the edges of the scene counts at most, as it makes the picture larger that is drawn. */
const MOST_BEYOND = 100;

const bounds = new Bounds();

/** Blurs what it is on, past the edges of a layer, but without fading at those of the scene. */
export abstract class BlurringShader extends ShaderLayer {
  protected blurred!: Blurred;

  buildShader(): void {
    super.buildShader();
    this.blurred = new Blurred();
    // PixiJS asks for it each time it draws, and only then is the place of the layer up to date.
    Object.defineProperty(this.shader, "padding", {
      get: () => this.getRoom(),
    });
  }

  /** The shape stays sharp, and only the colours in it are blurred. */
  protected keepsShape(): boolean {
    return this.getFieldBoolean("ignoreAlpha");
  }

  /** How far the shape goes beyond itself. */
  protected abstract getShapeReach(): number;

  /** How far away what a pixel gets comes from at most, as far as that is drawn beyond the edges of the scene. */
  protected abstract getMostReach(): number;

  /** How far the colours of a pixel go beyond it, with the radius in this field. Without a radius that is nowhere. */
  protected getReach(field: string): number {
    const radius = between(0, Math.abs(this.getFieldValue(field)), MOST_RADIUS);
    return Math.hypot(1, REACH * radius) - 1;
  }

  /** From the edges of what it is on to those of the scene, on the left, at the top, on the right and at the bottom. */
  private getDistances(): number[] {
    const { canvas } = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    const { minX, minY, maxX, maxY } = this.getBounds(bounds);
    return [minX, minY, canvas.width - maxX, canvas.height - maxY];
  }

  /**
   * How far around the picture is drawn too. The blur goes past its edges, and what is beyond the edges of the scene
   * reaches into it. It is never more than there is on any side, so what fits the scene exactly needs none.
   */
  private getRoom(): number {
    // Without a reach nothing is needed there.
    const [shape, most] = [this.getShapeReach(), this.getMostReach()].map(
      (reach) => (reach > 0 ? reach + 1 : 0),
    ) as [number, number];
    return Math.ceil(
      Math.max(
        ...this.getDistances().map((distance) =>
          distance > 0
            ? Math.min(shape, distance - ROUNDING)
            : Math.min(most, -distance - ROUNDING, MOST_BEYOND),
        ),
      ),
    );
  }

  /**
   * Nobody sees that a picture ends at an edge of the scene or beyond it, so there its last pixels go on, or whatever fills
   * the scene would fade at its edges. Elsewhere there is nothing beside it.
   */
  protected getLastPixels(input: Texture): LastPixels {
    const { width, height } = input.frame;
    const { x, y } = this.start;
    const [left, top, right, bottom] = this.getDistances().map(
      (distance) => distance <= ROUNDING,
    );
    const { minX, minY, maxX, maxY } = bounds;
    // Only whole pixels, as one that is partly covered is partly transparent.
    return [
      left ? Math.max(Math.ceil(minX - ROUNDING) - x, 0) + 0.5 : -Infinity,
      top ? Math.max(Math.ceil(minY - ROUNDING) - y, 0) + 0.5 : -Infinity,
      right ? Math.min(Math.floor(maxX + ROUNDING) - x, width) - 0.5 : Infinity,
      bottom ? Math.min(Math.floor(maxY + ROUNDING) - y, height) - 0.5 : Infinity,
    ];
  }

  unbind(): void {
    super.unbind();
    this.blurred.destroy();
  }
}
