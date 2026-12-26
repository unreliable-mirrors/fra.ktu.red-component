import {
  Filter,
  type FilterSystem,
  type RenderSurface,
  Texture,
  TexturePool,
  type TextureSource,
  type UniformData,
  UniformGroup,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import premultiplied from "../premultiplied.frag?raw";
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
  /** How many degrees the arms turn from the middle to their ends. */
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
  private huesUniforms!: UniformGroup;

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
    this.huesUniforms = new UniformGroup({ uBlock: { value: 1, type: "f32" } });
    this.hues = Filter.from({
      gl: { vertex: huesVertex, fragment: premultiplied + hue + huesFragment },
      resources: { uniforms: this.huesUniforms },
    });
    this.shader.apply = (...args) => this.draw(...args);
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uHues: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uBlock: { value: 1, type: "f32" },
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
  private draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const { width, height } = input.frame;
    const block = Math.round(this.getRadius() / BLOCKS_IN_RADIUS);
    const largest = Math.min(MOST_IN_BLOCK, width, height);
    this.uniforms.uniforms.uBlock = this.huesUniforms.uniforms.uBlock =
      Math.max(1, Math.min(block, Math.floor(largest)));

    const hues = TexturePool.getSameSizeTexture(input);
    this.uniforms.uniforms.uHuesScale = [
      input.source.pixelWidth / hues.source.pixelWidth,
      input.source.pixelHeight / hues.source.pixelHeight,
    ];
    filterManager.applyFilter(this.hues, input, hues, true);
    this.shader.resources.uHues = hues.source;
    filterManager.applyFilter(this.shader, input, output, clearMode);
    this.shader.resources.uHues = Texture.EMPTY.source;
    TexturePool.returnTexture(hues);
  }

  unbind(): void {
    super.unbind();
    this.hues.destroy();
  }
}
