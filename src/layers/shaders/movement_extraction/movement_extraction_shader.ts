import {
  Color,
  type FilterSystem,
  type Rectangle,
  type RenderSurface,
  Texture,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { EarlierPicturesShader } from "../earlier_pictures_shader.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./movement_extraction_shader.frag?raw";

export type MovementExtractionShaderState = ShaderLayerState & {
  /** The picture is compared with the one so many steps of 1/30 second ago, from 1 to 12. */
  delay: number;
  /** How much a pixel has to change to count as moving, from 0 to 1. */
  threshold: number;
  /** From so much less than the threshold to so much more, a pixel appears little by little. */
  softness: number;
  /** How much of what moves is seen. Above 1, faint movement and faint differences get stronger. */
  strength: number;
  /** What moves has its own colours, or `color`, or is the difference between the two pictures. */
  show: "own" | "colour" | "difference";
  color: string;
  /** What becomes of what stands still. */
  rest: "transparent" | "black" | "colour";
  restColor: string;
};

const SHOWS: MovementExtractionShaderState["show"][] = ["own", "colour", "difference"];
const DIFFERENCE = 2;
const LONGEST_DELAY = 12;

const between = (least: number, value: number, most: number): number =>
  Math.min(Math.max(value || 0, least), most);

export class MovementExtractionShader extends EarlierPicturesShader {
  declare _state: MovementExtractionShaderState;
  fragment: string = fragment;

  static getDefaultState(sceneStateId: string): MovementExtractionShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "movement_extraction",
      name: "movement_extraction_" + getCount(sceneStateId),
      delay: 3,
      threshold: 0.1,
      softness: 0.05,
      strength: 1,
      show: "own",
      color: "#ff0f4b",
      rest: "transparent",
      restColor: "#0f0f4b",
    };
  }

  /** Only a difference is seen where the thing isn't any more. */
  protected getEarlierPlaces(): Rectangle[] {
    const earlier = this.getShow() === DIFFERENCE && this.getEarlier();
    return earlier && earlier !== "nothing" ? [earlier.place] : [];
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { uEarlier: Texture.EMPTY.source };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uKnown: { value: 0, type: "i32" },
      uPlace: { value: new Float32Array(4), type: "vec4<f32>" },
      uPixel: { value: 1, type: "f32" },
      uThreshold: { value: this.getThreshold(), type: "f32" },
      uSoftness: { value: this.getSoftness(), type: "f32" },
      uStrength: { value: this.getStrength(), type: "f32" },
      uShow: { value: this.getShow(), type: "i32" },
      uColor: { value: this.getColor("color"), type: "vec4<f32>" },
      uRestColor: { value: this.getRestColor(), type: "vec4<f32>" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    const { uniforms } = this.uniforms;
    uniforms.uThreshold = this.getThreshold();
    uniforms.uSoftness = this.getSoftness();
    uniforms.uStrength = this.getStrength();
    uniforms.uShow = this.getShow();
    uniforms.uColor = this.getColor("color");
    uniforms.uRestColor = this.getRestColor();
  }

  /** A signal can give any number, and only whole ones make sense here. */
  private getDelay(): number {
    return between(1, Math.round(this.getFieldValue("delay")), LONGEST_DELAY);
  }

  private getThreshold(): number {
    return between(0, this.getFieldValue("threshold"), 1);
  }

  private getSoftness(): number {
    return between(0, this.getFieldValue("softness"), 1);
  }

  private getStrength(): number {
    return Math.max(0, this.getFieldValue("strength") || 0);
  }

  private getShow(): number {
    return Math.max(0, SHOWS.indexOf(this._state.show));
  }

  private getColor(field: "color" | "restColor"): number[] {
    const { red, green, blue } = new Color(this.getFieldValue(field));
    return [red, green, blue, 1];
  }

  /** Multiplied by its alpha. */
  private getRestColor(): number[] {
    const { rest } = this._state;
    if (rest === "colour") return this.getColor("restColor");
    return [0, 0, 0, rest === "black" ? 1 : 0];
  }

  private getEarlier() {
    return this.earlier.at(this.getDelay());
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const uniforms = this.uniforms.uniforms as {
      uKnown: number;
      uPlace: Float32Array;
      uPixel: number;
    };
    const { resources } = this.shader;
    const earlier = this._state.visible ? this.getEarlier() : undefined;
    uniforms.uKnown = earlier ? 1 : 0;
    if (earlier && earlier !== "nothing") {
      const { texture, used, place } = earlier;
      const [x, y] = [place.x - this.start.x, place.y - this.start.y];
      resources.uEarlier = texture.source;
      uniforms.uPlace.set([x, y, place.width, place.height]);
      uniforms.uPixel = place.width / (used[0] * texture.source.pixelWidth);
    } else {
      uniforms.uPlace.fill(0);
    }

    if (this._state.visible) {
      this.earlier.keep(
        filterManager,
        input,
        this.start,
        this.drawnPlace,
        1,
        // A signal can ask for a longer delay at any moment, and then those pictures have to be there.
        this._state.signaledFields?.["delay"] ? LONGEST_DELAY : this.getDelay(),
      );
    }
    this.drawAlsoAt(this.getEarlierPlaces(), input);
    filterManager.applyFilter(this.shader, input, output, clearMode);
    // A shader mustn't have a texture that is destroyed.
    resources.uEarlier = Texture.EMPTY.source;
  }
}
