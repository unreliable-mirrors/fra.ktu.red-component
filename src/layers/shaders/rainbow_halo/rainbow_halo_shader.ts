import {
  Filter,
  type FilterSystem,
  Point,
  type RenderSurface,
  Texture,
  TexturePool,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import {
  BEFORE_EVERY_FRAGMENT,
  ShaderLayer,
  type ShaderLayerState,
} from "../shader_layer.js";
import hue from "./hue.frag?raw";
import huesFragment from "./hues_shader.frag?raw";
import huesVertex from "./hues_shader.vert?raw";
import fragment from "./rainbow_halo_shader.frag?raw";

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

// Also in the shaders.
const MOST_ARMS = 64;
const MOST_IN_BLOCK = 16;
/** With blocks this many times smaller than the radius, the rings have no steps, and are still sharp. */
const BLOCKS_IN_RADIUS = 16;

export class RainbowHaloShader extends ShaderLayer {
  declare _state: RainbowHaloShaderState;
  fragment: string = hue + fragment;
  private hues!: Filter;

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
    this.hues = Filter.from({
      gl: {
        vertex: huesVertex,
        fragment: BEFORE_EVERY_FRAGMENT + hue + huesFragment,
      },
      resources: { uniforms: this.uniforms },
    });
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uHues: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uBlock: { value: 1, type: "f32" },
      uFirstBlock: { value: new Point(), type: "vec2<f32>" },
      uHuesScale: { value: [1, 1], type: "vec2<f32>" },
      uRadius: { value: this.getRadius(), type: "f32" },
      uTurns: { value: this.getFieldValue("turns"), type: "f32" },
      uShift: { value: this.getFieldValue("shift"), type: "f32" },
      uArms: { value: this.getArms(), type: "f32" },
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
    this.placeBlocks(input);

    const hues = TexturePool.getSameSizeTexture(input);
    uniforms.uHuesScale = [
      input.source.pixelWidth / hues.source.pixelWidth,
      input.source.pixelHeight / hues.source.pixelHeight,
    ];
    filterManager.applyFilter(this.hues, input, hues, true);
    this.shader.resources.uHues = hues.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uHues = Texture.EMPTY.source;
    TexturePool.returnTexture(hues);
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
  }
}
