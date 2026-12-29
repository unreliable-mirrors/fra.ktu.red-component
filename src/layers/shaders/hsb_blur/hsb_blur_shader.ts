import {
  Filter,
  type FilterSystem,
  type Point,
  type RenderSurface,
  Texture,
  TexturePool,
  type TextureSource,
  UniformGroup,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { isNarrow, type LastPixels } from "../blurred.js";
import vertex from "../blurred.vert?raw";
import { BlurringShader } from "../blurring_shader.js";
import { BEFORE_EVERY_FRAGMENT, ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import smooth from "../smooth.frag?raw";
import fragment from "./hsb_blur_shader.frag?raw";
import part from "./hsb_part.frag?raw";
import parts from "./hsb_parts.frag?raw";

export type HSBBlurShaderState = ShaderLayerState & {
  /** How strong each blur is, in pixels. It fades out at almost one and a half times as many. */
  hueRadius: number;
  saturationRadius: number;
  /** The shape is blurred with the lightness, so that light and alpha belong together. */
  lightnessRadius: number;
  /** The shape stays sharp, and only the colours in it are blurred. */
  ignoreAlpha: boolean;
};

type Part = {
  texture: Texture;
  /** Where the picture begins in it, in pixels of the picture, and how large its own pixels are. */
  place: [x: number, y: number, size: number];
};

export class HSBBlurShader extends BlurringShader {
  declare _state: HSBBlurShaderState;
  fragment: string = parts + smooth + fragment;
  private partUniforms!: UniformGroup;
  /** Draws a picture of the hue, or of the saturation, the lightness and alpha. */
  private partFilter!: Filter;

  static getDefaultState(sceneStateId: string): HSBBlurShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "hsb_blur",
      name: "hsb_blur_" + getCount(sceneStateId),
      hueRadius: 5,
      saturationRadius: 5,
      lightnessRadius: 5,
      ignoreAlpha: false,
    };
  }

  constructor(sceneStateId: string, state: HSBBlurShaderState, owner: string) {
    super(sceneStateId, state, owner);
  }

  buildShader(): void {
    super.buildShader();
    this.partUniforms = new UniformGroup({
      uMargin: { value: [0, 0], type: "vec2<f32>" },
      uTones: { value: 0, type: "i32" },
    });
    this.partFilter = Filter.from({
      gl: { vertex, fragment: BEFORE_EVERY_FRAGMENT + parts + part },
      resources: { uniforms: this.partUniforms },
    });
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    const { source } = Texture.EMPTY;
    return { uHues: source, uFurtherHues: source, uSaturations: source, uLights: source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uHuesPlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uFurtherHuesPlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uSaturationsPlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uLightsPlace: { value: [0, 0, 1], type: "vec3<f32>" },
      uIgnoreAlpha: { value: this.keepsShape() ? 1 : 0, type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uIgnoreAlpha = this.keepsShape() ? 1 : 0;
  }

  protected getShapeReach(): number {
    return this.keepsShape() ? 0 : this.getReach("lightnessRadius");
  }

  protected getMostReach(): number {
    return Math.max(
      this.getReach("hueRadius"),
      this.getReach("saturationRadius"),
      this.getReach("lightnessRadius"),
    );
  }

  /** Two of these pictures of `input`, blurred as far as `reaches` says. They are the same one if both reach as far. */
  private drawParts(
    filterManager: FilterSystem,
    input: Texture,
    tones: boolean,
    reaches: [number, number],
    last: LastPixels,
  ): [Part, Part] {
    // As in `Blurred`, for every version of PixiJS.
    const drawn = TexturePool.getSameSizeTexture({
      width: input.frame.width,
      height: input.frame.height,
      source: { _resolution: 1 },
    } as Texture);
    this.partUniforms.uniforms.uTones = tones ? 1 : 0;
    filterManager.applyFilter(this.partFilter, input, drawn, true);

    const blur = (reach: number): Part => {
      if (reach === 0) return { texture: drawn, place: [0, 0, 1] };
      const { texture, margin, size } = this.blurred.draw(
        filterManager,
        drawn,
        reach,
        this.uniforms.uniforms.uOrigin as Point,
        { last, within: !isNarrow(reach) },
      );
      return { texture, place: [...margin, size] };
    };
    const first = blur(reaches[0]);
    const second = reaches[1] === reaches[0] ? first : blur(reaches[1]);
    if (first.texture !== drawn && second.texture !== drawn) {
      TexturePool.returnTexture(drawn);
    }
    return [first, second];
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const hueReach = this.getReach("hueRadius");
    const lightReach = this.getReach("lightnessRadius");
    const last = this.getLastPixels(input);
    const [hues, furtherHues] = this.drawParts(
      filterManager,
      input,
      false,
      [hueReach, this.keepsShape() ? hueReach : Math.max(hueReach, lightReach)],
      last,
    );
    const [saturations, lights] = this.drawParts(
      filterManager,
      input,
      true,
      [this.getReach("saturationRadius"), lightReach],
      last,
    );

    const parts = {
      uHues: hues,
      uFurtherHues: furtherHues,
      uSaturations: saturations,
      uLights: lights,
    };
    const { resources } = this.shader;
    for (const [name, { texture, place }] of Object.entries(parts)) {
      resources[name] = texture.source;
      this.uniforms.uniforms[`${name}Place`] = place;
    }
    filterManager.applyFilter(this.shader, input, output, clearMode);
    for (const name of Object.keys(parts)) {
      resources[name] = Texture.EMPTY.source;
    }
    for (const texture of new Set(Object.values(parts).map(({ texture }) => texture))) {
      TexturePool.returnTexture(texture);
    }
  }

  unbind(): void {
    super.unbind();
    this.partFilter.destroy();
  }
}
