import {
  Application,
  Bounds,
  type Container,
  Filter,
  type FilterSystem,
  Graphics,
  Matrix,
  Point,
  Rectangle,
  type RenderSurface,
  Sprite,
  type Texture,
  TextureSource,
  UniformGroup,
  type UniformData,
} from "pixi.js";
import { BaseLayer } from "../base_layer.js";
import type { LayerState } from "../ilayer.js";
import { DataStore, type DisplayLayerState } from "../../index.js";
import type { DisplayLayer } from "../display/display_layer.js";
import vertex from "./defaultFilter.vert?raw";
import place from "./place.frag?raw";
import premultiplied from "./premultiplied.frag?raw";
import { addReach, filtersOf, setFilters } from "../../helpers/reach.js";
import { getSignal } from "../../helpers/signals.js";

export type ShaderLayerState = LayerState & {
  redDryWet: number;
  greenDryWet: number;
  blueDryWet: number;
  alphaDryWet: number;
};

/** What is in front of the code of every shader. */
export const BEFORE_EVERY_FRAGMENT = premultiplied + place;

/** Stands at the scene's upper left corner, to find out where what is drawn begins. */
const CORNER = new Sprite();
const cornerMatrix = new Matrix();
const drawnBounds = new Bounds();
/** The place of a layer is worked out with small errors, and one on a whole pixel must not count as just before it. */
export const ROUNDING = 0.001;

export abstract class ShaderLayer extends BaseLayer {
  declare _state: ShaderLayerState;
  shader!: Filter;
  abstract fragment: string;
  uniforms!: UniformGroup;
  /** Where the picture that the shader gets begins, as a place in the scene. */
  protected start = new Point();
  /** Where the shader draws, in the scene. All that it gets is in there. */
  protected drawnPlace = new Rectangle();

  static getDefaultState(sceneStateId: string): ShaderLayerState {
    return {
      ...BaseLayer.getDefaultState(sceneStateId),
      type: "pixelate",
      name: "shader",
      redDryWet: 1,
      greenDryWet: 1,
      blueDryWet: 1,
      alphaDryWet: 1,
    };
  }

  constructor(sceneStateId: string, state: LayerState, owner: string) {
    super(sceneStateId, state, owner);
  }

  onStateChange(): void {
    this.updateUniforms();
    this.updateFilters();
  }

  onSignalChange(): void {
    this.updateUniforms();
  }

  /** It may have been hidden or shown. */
  private updateFilters(): void {
    if (!this.isOnScene()) {
      this.getOwnLayer()?.updateFilters();
      return;
    }
    const store = DataStore.getInstance();
    const { stage } = store.getStore("application") as Application;
    setFilters(stage, store.getStore("instances." + this.owner));
  }

  bind(): void {
    this.buildShader();
  }

  buildShader() {
    this.uniforms = new UniformGroup({
      ...this.defaultUniforms(),
      ...this.setupUniformValues(),
    });
    const uniforms = this.uniforms;
    this.shader = Filter.from({
      gl: {
        vertex: this.getVertex(),
        fragment: BEFORE_EVERY_FRAGMENT + this.fragment,
      },
      resources: { uniforms, ...this.getExtraTextures() },
    });
    // Only while it is drawn are the place of what it is drawn on, and those of the layers, known and up to date.
    this.shader.apply = (filterManager, input, output, clearMode) => {
      this.place(filterManager, input);
      this.draw(filterManager, input, output, clearMode);
    };
  }

  /** Draws `input` with this shader into `output`. */
  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    filterManager.applyFilter(this.shader, input, output, clearMode);
  }

  protected isOnScene(): boolean {
    return this.owner === this.sceneStateId + ".shaders";
  }

  /** The layer that the shader is on, or nothing if it is on the whole scene. */
  protected getOwnLayer(): DisplayLayer | undefined {
    return this.isOnScene()
      ? undefined
      : DataStore.getInstance().getStore(
          "instances." + this.owner.slice(0, -".shaders".length),
        );
  }

  /** What the shader is drawn on. */
  protected getDrawn(): Container {
    return (
      this.getOwnLayer()?.mainSprite ??
      (DataStore.getInstance().getStore("application") as Application).stage
    );
  }

  /** Where what the shader is on is in the scene, with what the shaders before it draw elsewhere. */
  protected getBounds(bounds: Bounds): Bounds {
    const drawn = this.getDrawn();
    drawn.getFastGlobalBounds(true, bounds);
    const filters = filtersOf(drawn);
    addReach(filters.slice(0, filters.indexOf(this.shader)), bounds);
    return bounds;
  }

  /** Puts the middle of what the shader is on, as a place in the scene, into `middle`. */
  protected getMiddle(middle: Point): void {
    const layer = this.getOwnLayer();
    if (!layer) {
      const { canvas } = DataStore.getInstance().getStore(
        "application",
      ) as Application;
      middle.set(canvas.width / 2, canvas.height / 2);
      return;
    }
    const { anchor, texture, worldTransform } = layer.mainSprite;
    middle.set(
      (0.5 - anchor.x) * texture.orig.width,
      (0.5 - anchor.y) * texture.orig.height,
    );
    worldTransform.apply(middle, middle);
  }

  /** Finds out where in the picture that it gets the layer or the scene is. */
  protected place(filterManager: FilterSystem, input: Texture): void {
    const { tx, ty } = filterManager.calculateSpriteMatrix(
      cornerMatrix,
      CORNER,
    );
    this.start.set(tx, ty);

    const { uOrigin, uArea, uDrawn } = this.uniforms.uniforms as {
      uOrigin: Point;
      uArea: Float32Array;
      uDrawn: Float32Array;
    };
    const drawn = this.getDrawn();
    if (this.getOwnLayer()) {
      const { minX, minY } = drawn.getFastGlobalBounds(true, drawnBounds);
      // Blocks are whole pixels, and a layer that isn't on whole ones is drawn from the one it begins in.
      uOrigin.set(Math.floor(minX + ROUNDING) - tx, Math.floor(minY + ROUNDING) - ty);
    } else {
      uOrigin.set(-tx, -ty);
    }

    const filters = filtersOf(drawn);
    const index = filters.indexOf(this.shader);
    const roomOf = (filters: Filter[]) =>
      filters.reduce((sum, { padding }) => sum + padding, 0);
    const before = roomOf(filters.slice(0, index));
    const own = this.shader.padding;
    const after = roomOf(filters.slice(index + 1));
    const { width, height } = input.frame;

    // Whole pixels, counted from where the picture begins.
    const { minX, minY, maxX, maxY } = this.getBounds(drawnBounds);
    const left = Math.floor(minX + ROUNDING) - tx;
    const top = Math.floor(minY + ROUNDING) - ty;
    const right = Math.ceil(maxX - ROUNDING) - tx;
    const bottom = Math.ceil(maxY - ROUNDING) - ty;

    // The room that those after it need around the picture isn't part of what it is on. But what is beyond the edges of the
    // scene is, and a Drop Shadow after this one lets it cast a shadow into the scene.
    const drawnLeft = Math.max(left - before - own, 0);
    const drawnTop = Math.max(top - before - own, 0);
    uDrawn.set([
      drawnLeft,
      drawnTop,
      Math.max(Math.min(right + before + own, width) - drawnLeft, 0),
      Math.max(Math.min(bottom + before + own, height) - drawnTop, 0),
    ]);
    this.drawnPlace.set(tx + uDrawn[0]!, ty + uDrawn[1]!, uDrawn[2]!, uDrawn[3]!);

    const inside = own + after;
    const { width: textureWidth, height: textureHeight } = input.source;
    uArea.set([
      (Math.max(left - before, inside) + 0.5) / textureWidth,
      (Math.max(top - before, inside) + 0.5) / textureHeight,
      (Math.min(right + before, width - inside) - 0.5) / textureWidth,
      (Math.min(bottom + before, height - inside) - 0.5) / textureHeight,
    ]);
  }

  defaultUniforms(): {
    [key: string]: UniformData;
  } {
    return {
      uDryWet: {
        value: [
          this.getFieldValue("redDryWet"),
          this.getFieldValue("greenDryWet"),
          this.getFieldValue("blueDryWet"),
          this.getFieldValue("alphaDryWet"),
          1,
        ],
        type: "vec4<f32>",
      },
      uSize: {
        value: new Point(
          DataStore.getInstance().getStore(this.sceneStateId + ".width"),
          DataStore.getInstance().getStore(this.sceneStateId + ".height"),
        ),
        type: "vec2<f32>",
      },
      uTime: { value: Math.random(), type: "f32" },
      uOrigin: { value: new Point(), type: "vec2<f32>" },
      uArea: { value: new Float32Array(4), type: "vec4<f32>" },
      uDrawn: { value: new Float32Array(4), type: "vec4<f32>" },
    };
  }

  updateUniforms() {
    this.uniforms.uniforms.uDryWet = [
      this.getFieldValue("redDryWet"),
      this.getFieldValue("greenDryWet"),
      this.getFieldValue("blueDryWet"),
      this.getFieldValue("alphaDryWet"),
      1,
    ];
    this.uniforms.uniforms.uSize = new Point(
      DataStore.getInstance().getStore(this.sceneStateId + ".width"),
      DataStore.getInstance().getStore(this.sceneStateId + ".height"),
    );
  }

  abstract setupUniformValues(): {
    [key: string]: UniformData;
  };

  getVertex(): string {
    return vertex;
  }

  getExtraTextures(): {
    [key: string]: TextureSource;
  } {
    return {};
  }

  tick(time: any, loop: boolean): void {
    super.tick(time, loop);
    if (this._state.signaledFields["refresh"]) {
      const signal = getSignal(
        this.sceneStateId,
        this._state.signaledFields["refresh"],
      );
      if (signal?.changed && signal.getValue() === 1) {
        this.reTime();
      }
    }
  }

  reTime() {
    this.uniforms.uniforms.uTime = Math.random();
  }

  unbind(): void {
    super.unbind();

    this.shader.destroy();
    this.shader = undefined as any;
    this.uniforms = undefined as any;
  }
}
