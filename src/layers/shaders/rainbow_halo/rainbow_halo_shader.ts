import {
  Filter,
  type FilterSystem,
  Point,
  type RenderSurface,
  RenderTarget,
  Texture,
  TexturePool,
  TextureSource,
  type UniformData,
  type WebGLRenderer,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import {
  BEFORE_EVERY_FRAGMENT,
  ShaderLayer,
  type ShaderLayerState,
} from "../shader_layer.js";
import around from "./around.frag?raw";
import aroundFragment from "./around_shader.frag?raw";
import aroundVertex from "./around_shader.vert?raw";
import hue from "./hue.frag?raw";
import huesFragment from "./hues_shader.frag?raw";
import huesVertex from "./hues_shader.vert?raw";
import fragment from "./rainbow_halo_shader.frag?raw";
import twistedFragment from "./twisted_shader.frag?raw";

export type RainbowHaloShaderState = ShaderLayerState & {
  /** How far the halo reaches, in pixels. */
  radius: number;
  /** How many times the rainbow runs around. */
  turns: number;
  /** Moves the rainbow along. At 1 it is where it was at 0. */
  shift: number;
  /** In how many directions it looks: few give stars and spikes in place of rings. */
  arms: number;
  /**
   * Swirls the rainbow around whatever has the halo: its rays turn by so many degrees from one end of the halo to the
   * other. Below 0 they turn the other way. The arms turn as far, from the middle to their ends.
   */
  twist: number;
  /** How much more colourful and lighter the halo is, from 0 to 1. */
  glow: number;
};

const MOST_ARMS = 64;
/** In all arms together. Rounded up, so that every arm has as many. */
const SAMPLES = 256;
/**
 * Where there are more places in an arm than this many in a block, one stands for several of them. The graphics card
 * mixes the blocks beside each other, so that hardly makes a difference.
 */
const PLACES_IN_BLOCK = 2;
const MOST_IN_BLOCK = 16;
/** With blocks this many times smaller than the radius, the rings have no steps, and are still sharp. */
const BLOCKS_IN_RADIUS = 16;
/** Fewer arms draw sharp lines, and those have to be worked out for each pixel. */
const LEAST_ARMS = 12;
/** With at least such a twist, in radians, the arms are curved, and fewer of them draw no sharp lines either. */
const CURVED = Math.PI / 6;
const LEAST_CURVED_ARMS = 5;
/**
 * What is around them is drawn for places so many pixels apart at least, and so many blocks if that is more. The nearer
 * they are, the less it differs from a halo that is worked out for each pixel.
 */
const LEAST_APART = 2;
const BLOCKS_APART = 0.5;
/** Also in the shaders. So many of those places more on each side, for a curve through four of them. */
const ROOM = 2;
/** What is around those places is kept in textures of so many pixels, or twice that and so on, so that they last. */
const KEPT_SIZE = 128;

/** What stands before the shaders that look around, or that use what others found. */
const lookingFor = (twisted: boolean): string => `${hue}#define TWISTED ${Number(twisted)}\n${around}`;
/** The code for a halo that is worked out for each pixel, or from what is around a few places. */
const fragmentFor = (twisted: boolean, places: boolean): string =>
  `${lookingFor(twisted)}#define PLACES ${Number(places)}\n${fragment}`;

export class RainbowHaloShader extends ShaderLayer {
  declare _state: RainbowHaloShaderState;
  fragment: string = fragmentFor(false, false);
  private hues!: Filter;
  /** As `shader`, for arms that twist. */
  private twisting!: Filter;
  /** They draw what is around a few places, and then the halo from that. */
  private straight!: { around: Filter; halo: Filter };
  private twisted!: { around: Filter; halo: Filter };
  /** What is around those places, if the arms twist. */
  private kept?: RenderTarget;

  static getDefaultState(sceneStateId: string): RainbowHaloShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "rainbow_halo",
      name: "rainbow_halo_" + getCount(sceneStateId),
      radius: 40,
      turns: 2,
      shift: 0,
      arms: 32,
      twist: 0,
      glow: 0.5,
    };
  }

  buildShader(): void {
    super.buildShader();
    const create = (vertex: string, fragment: string, textures: string[]) =>
      Filter.from({
        gl: { vertex, fragment: BEFORE_EVERY_FRAGMENT + fragment },
        resources: {
          uniforms: this.uniforms,
          ...Object.fromEntries(textures.map((name) => [name, Texture.EMPTY.source])),
        },
      });
    this.hues = create(huesVertex, hue + huesFragment, []);
    this.twisting = create(this.getVertex(), fragmentFor(true, false), ["uHues"]);
    this.straight = {
      around: create(aroundVertex, lookingFor(false) + aroundFragment, ["uHues"]),
      halo: create(this.getVertex(), fragmentFor(false, true), ["uAround"]),
    };
    this.twisted = {
      around: create(aroundVertex, lookingFor(true) + twistedFragment, ["uHues"]),
      halo: create(this.getVertex(), fragmentFor(true, true), [
        "uAround",
        "uSecond",
        "uThird",
      ]),
    };
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uHues: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uBlock: { value: 1, type: "f32" },
      uGrid: { value: 1, type: "f32" },
      uFirstBlock: { value: new Point(), type: "vec2<f32>" },
      uHuesScale: { value: [1, 1], type: "vec2<f32>" },
      uRadius: { value: this.getRadius(), type: "f32" },
      uTurns: { value: this.getFieldValue("turns"), type: "f32" },
      uShift: { value: this.getFieldValue("shift"), type: "f32" },
      uArms: { value: this.getArms(), type: "i32" },
      uSteps: { value: 1, type: "i32" },
      uMerged: { value: 1, type: "f32" },
      uTwist: { value: this.getTwist(), type: "f32" },
      uGlow: { value: this.getFieldValue("glow"), type: "f32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uRadius = this.getRadius();
    this.uniforms.uniforms.uTurns = this.getFieldValue("turns");
    this.uniforms.uniforms.uShift = this.getFieldValue("shift");
    this.uniforms.uniforms.uArms = this.getArms();
    this.uniforms.uniforms.uTwist = this.getTwist();
    this.uniforms.uniforms.uGlow = this.getFieldValue("glow");
  }

  private getRadius(): number {
    return Math.max(0, this.getFieldValue("radius"));
  }

  /** A signal can give any number, and only whole ones make sense here. */
  private getArms(): number {
    const arms = Math.round(this.getFieldValue("arms"));
    return Math.min(Math.max(arms || 1, 1), MOST_ARMS);
  }

  private getTwist(): number {
    return (this.getFieldValue("twist") * Math.PI) / 180;
  }

  /**
   * First the hues of the picture, in blocks, then the halo from them. That way a picture as large as a screen takes
   * milliseconds, and wide rings are smooth too.
   */
  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { width, height } = input.frame;
    const block = Math.round(this.getRadius() / BLOCKS_IN_RADIUS);
    const largest = Math.min(MOST_IN_BLOCK, width, height);
    const uniforms = this.uniforms.uniforms;
    uniforms.uBlock = Math.max(1, Math.min(block, Math.floor(largest)));
    uniforms.uGrid = Math.max(LEAST_APART / (uniforms.uBlock as number), BLOCKS_APART);
    this.placeBlocks(input);
    this.placeSteps();

    const hues = TexturePool.getSameSizeTexture(input);
    uniforms.uHuesScale = [
      input.source.pixelWidth / hues.source.pixelWidth,
      input.source.pixelHeight / hues.source.pixelHeight,
    ];
    filterManager.applyFilter(this.hues, input, hues, true);
    if (!this.usesPlaces(filterManager, input)) {
      const halo = uniforms.uTwist === 0 ? this.shader : this.twisting;
      halo.resources.uHues = hues.source;
      filterManager.applyFilter(halo, input, output, clearMode);
      halo.resources.uHues = Texture.EMPTY.source;
    } else if (uniforms.uTwist === 0) {
      const { around, halo } = this.straight;
      const drawn = TexturePool.getSameSizeTexture(input);
      around.resources.uHues = hues.source;
      filterManager.applyFilter(around, input, drawn, true);
      around.resources.uHues = Texture.EMPTY.source;
      halo.resources.uAround = drawn.source;
      filterManager.applyFilter(halo, input, output, clearMode);
      halo.resources.uAround = Texture.EMPTY.source;
      TexturePool.returnTexture(drawn);
    } else {
      const { around, halo } = this.twisted;
      const kept = this.getKept(input);
      around.resources.uHues = hues.source;
      filterManager.applyFilter(around, input, kept, true);
      around.resources.uHues = Texture.EMPTY.source;
      const [first, second, third] = kept.colorTextures;
      halo.resources.uAround = first;
      halo.resources.uSecond = second;
      halo.resources.uThird = third;
      filterManager.applyFilter(halo, input, output, clearMode);
    }
    TexturePool.returnTexture(hues);
  }

  /**
   * What is around changes little from one block to the next, so it is enough to look around from a few places. That
   * would show if a block is a single pixel.
   */
  private usesPlaces({ renderer }: FilterSystem, input: Texture): boolean {
    const { uBlock, uTwist } = this.uniforms.uniforms as { uBlock: number; uTwist: number };
    const { width, height } = input.frame;
    return (
      uBlock > 1 &&
      this.getArms() >= (Math.abs(uTwist) >= CURVED ? LEAST_CURVED_ARMS : LEAST_ARMS) &&
      // Otherwise those beside the edges have no room in a texture of the same size.
      Math.min(width, height) > 4 * ROOM + 2 &&
      // With a twist it takes more than 8 bits, which not every graphics card can draw.
      (uTwist === 0 ||
        !!(renderer as WebGLRenderer).gl.getExtension("EXT_color_buffer_float"))
    );
  }

  /** Large enough for all those places. It only ever grows, as a new one takes time. */
  private getKept(input: Texture): RenderTarget {
    const { uBlock, uGrid, uFirstBlock } = this.uniforms.uniforms as {
      uBlock: number;
      uGrid: number;
      uFirstBlock: Point;
    };
    const sizeFor = (size: number, first: number) => {
      const places = Math.ceil((size - Math.min(first, 0)) / (uBlock * uGrid)) + 2 * ROOM;
      return Math.ceil(places / KEPT_SIZE) * KEPT_SIZE;
    };
    const width = sizeFor(input.frame.width, uFirstBlock.x);
    const height = sizeFor(input.frame.height, uFirstBlock.y);
    if (!this.kept) {
      const colorTextures = [1, 2, 3].map(
        () => new TextureSource({ width, height, format: "rgba32float", scaleMode: "nearest" }),
      );
      this.kept = new RenderTarget({ colorTextures });
    } else if (width > this.kept.width || height > this.kept.height) {
      this.kept.resize(
        Math.max(width, this.kept.width),
        Math.max(height, this.kept.height),
      );
    }
    return this.kept;
  }

  private placeSteps(): void {
    const uniforms = this.uniforms.uniforms;
    const arms = this.getArms();
    const steps = Math.ceil(SAMPLES / arms);
    const inBlock = (steps * (uniforms.uBlock as number)) / this.getRadius();
    const merged = Math.min(Math.max(Math.floor(inBlock / PLACES_IN_BLOCK), 1), steps);
    uniforms.uSteps = Math.ceil(steps / merged);
    uniforms.uMerged = merged;
  }

  /** The blocks begin at the corner of the layer or the scene too, also where that is outside the picture. */
  private placeBlocks(input: Texture): void {
    const { uBlock, uFirstBlock, uOrigin, uArea } = this.uniforms.uniforms as {
      uBlock: number;
      uFirstBlock: Point;
      uOrigin: Point;
      uArea: Float32Array;
    };
    const firstFrom = (origin: number, area: number) =>
      origin + Math.floor((area - origin) / uBlock) * uBlock;
    uFirstBlock.set(
      firstFrom(uOrigin.x, Math.floor(uArea[0]! * input.source.width)),
      firstFrom(uOrigin.y, Math.floor(uArea[1]! * input.source.height)),
    );
  }

  unbind(): void {
    super.unbind();
    this.hues.destroy();
    this.twisting.destroy();
    for (const { around, halo } of [this.straight, this.twisted]) {
      around.destroy();
      halo.destroy();
    }
    const textures = this.kept?.colorTextures ?? [];
    this.kept?.destroy();
    for (const texture of textures) texture.destroy();
    this.kept = undefined;
  }
}
