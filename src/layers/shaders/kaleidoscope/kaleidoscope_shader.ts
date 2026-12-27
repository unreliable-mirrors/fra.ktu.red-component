import {
  Bounds,
  type FilterSystem,
  type Point,
  Rectangle,
  type Texture,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { setReach } from "../../../helpers/reach.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./kaleidoscope_shader.frag?raw";

export type KaleidoscopeShaderState = ShaderLayerState & {
  /** How often the pattern repeats around its centre. Each segment is a wedge of the picture and its mirror image. */
  segments: number;
  /**
   * Which part of the picture is taken, in degrees, clockwise. At 0 it is the wedge to the right of straight up, which then
   * shows what is there anyway.
   */
  angle: number;
  /** How large the picture is in the pattern: 1 is as it is, and 2 twice as large. */
  zoom: number;
  /** Where the centre is, as for a layer: 0.5 is the middle of the layer or the scene. */
  panX: number;
  panY: number;
};

const LEAST_ZOOM = 0.01;
/** A layer with a longer side than this, in pixels, is only drawn as far as it is in the scene. */
const LONGEST_SIDE = 4096;
/** The same for one that is larger than the scene by more than this. */
const MOST_SCENES = 4;
/** Places are worked out with small errors. */
const ROUNDING = 0.001;

const bounds = new Bounds();

export class KaleidoscopeShader extends ShaderLayer {
  declare _state: KaleidoscopeShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): KaleidoscopeShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "kaleidoscope",
      name: "kaleidoscope_" + getCount(sceneStateId),
      segments: 6,
      angle: 0,
      zoom: 1,
      panX: 0.5,
      panY: 0.5,
    };
  }

  buildShader(): void {
    super.buildShader();
    if (this.isOnScene()) {
      // The pattern fills the scene, also where nothing is.
      setReach(this.shader, () => (this._state.visible ? [this.getScene()] : []));
    } else {
      // PixiJS asks for it each time it draws, and only then is the place of the layer up to date.
      Object.defineProperty(this.shader, "clipToViewport", {
        get: () => !this.needsWholeLayer(),
      });
    }
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uPicture: { value: new Float32Array(4), type: "vec4<f32>" },
      uReadable: { value: new Float32Array(4), type: "vec4<f32>" },
      uCentre: { value: new Float32Array(2), type: "vec2<f32>" },
      uSegments: { value: this.getSegments(), type: "f32" },
      uAngle: { value: this.getAngle(), type: "f32" },
      uZoom: { value: this.getZoom(), type: "f32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uSegments = this.getSegments();
    this.uniforms.uniforms.uAngle = this.getAngle();
    this.uniforms.uniforms.uZoom = this.getZoom();
  }

  /** A signal can give any number, and only a whole one closes the circle. */
  private getSegments(): number {
    return Math.max(1, Math.round(this.getFieldValue("segments")) || 1);
  }

  /** In radians, less than one turn, as graphics cards are less exact with large ones. */
  private getAngle(): number {
    return ((this.getFieldValue("angle") % 360) * Math.PI) / 180 || 0;
  }

  private getZoom(): number {
    return Math.max(LEAST_ZOOM, this.getFieldValue("zoom") || 0);
  }

  private getScene(): Rectangle {
    const { x, y } = this.uniforms.uniforms.uSize as Point;
    return new Rectangle(0, 0, x, y);
  }

  /**
   * What is outside the scene can be seen in the pattern, so a layer that is partly there is drawn as a whole, unless it is too
   * large. After an Onion Skin its picture is as large as the scene.
   */
  private needsWholeLayer(): boolean {
    const drawn = this.getDrawn();
    if (!this._state.visible || drawn.filterArea) return false;
    const scene = this.getScene();
    const { minX, minY, maxX, maxY, width, height } = drawn.getFastGlobalBounds(
      true,
      bounds,
    );
    return (
      maxX > 0 &&
      maxY > 0 &&
      minX < scene.width &&
      minY < scene.height &&
      Math.max(width, height) <= LONGEST_SIDE &&
      width * height <= MOST_SCENES * scene.width * scene.height
    );
  }

  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    const { uOrigin, uArea, uDrawn, uPicture, uReadable, uCentre } = this.uniforms
      .uniforms as Record<string, Float32Array> & { uOrigin: Point };
    // Where grids begin, in the scene.
    const originX = this.start.x + uOrigin.x;
    const originY = this.start.y + uOrigin.y;
    const scene = this.getScene();

    // The bounds of a layer aren't rounded, so that the pattern moves evenly with it.
    if (this.isOnScene()) {
      bounds.set(0, 0, scene.width, scene.height);
    } else {
      this.getDrawn().getFastGlobalBounds(true, bounds);
    }
    const left = bounds.minX - originX;
    const top = bounds.minY - originY;
    const right = bounds.maxX - originX;
    const bottom = bounds.maxY - originY;
    uPicture!.set([left, top, right, bottom]);
    uCentre!.set([
      left + this.getFieldValue("panX") * (right - left),
      top + this.getFieldValue("panY") * (bottom - top),
    ]);

    if (this.isOnScene()) {
      uReadable!.set([0.5, 0.5, scene.width - 0.5, scene.height - 0.5]);
      // More than where something is.
      const drawn = new Rectangle(...(uDrawn as unknown as [number, number, number, number]));
      drawn.enlarge(new Rectangle(uOrigin.x, uOrigin.y, scene.width, scene.height));
      drawn.fit(new Rectangle(0, 0, input.frame.width, input.frame.height));
      uDrawn!.set([drawn.x, drawn.y, drawn.width, drawn.height]);
      return;
    }
    // A pixel belongs to the layer if its middle does.
    const { width, height } = input.source;
    uReadable!.set([
      Math.max(Math.ceil(left - 0.5 + ROUNDING) + 0.5, uArea![0]! * width - uOrigin.x),
      Math.max(Math.ceil(top - 0.5 + ROUNDING) + 0.5, uArea![1]! * height - uOrigin.y),
      Math.min(Math.ceil(right - 0.5 - ROUNDING) - 0.5, uArea![2]! * width - uOrigin.x),
      Math.min(Math.ceil(bottom - 0.5 - ROUNDING) - 0.5, uArea![3]! * height - uOrigin.y),
    ]);
  }
}
