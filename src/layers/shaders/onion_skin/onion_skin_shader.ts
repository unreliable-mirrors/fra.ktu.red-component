import {
  Color,
  type FilterSystem,
  Rectangle,
  type RenderSurface,
  Texture,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { EarlierPictures } from "../../../helpers/earlier_pictures.js";
import { getCount } from "../../../helpers/ids.js";
import { setReach } from "../../../helpers/reach.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import fragment from "./onion_skin_shader.frag?raw";

export type OnionSkinShaderState = ShaderLayerState & {
  /** How many earlier pictures are seen, from 1 to 12. */
  copies: number;
  /** One is made each time that so many steps of 1/30 second are over. */
  spacing: number;
  /** Of the newest copy, from 0 to 1. */
  opacity: number;
  /** How much of that is gone when a copy is the oldest: at 0 all are equal, and at 1 they fade out completely. */
  falloff: number;
  tint: string;
  /** How much of the tint the copies have, from 0 to 1. What is black stays black. */
  tintStrength: number;
  /** Whether the copies are in front of the picture. */
  front: boolean;
};

// Also in the shader.
const MOST_COPIES = 12;

const textureName = (i: number) => "uCopy" + i;

const between = (least: number, value: number, most: number): number =>
  Math.min(Math.max(value || 0, least), most);

export class OnionSkinShader extends ShaderLayer {
  declare _state: OnionSkinShaderState;
  fragment: string = fragment;
  private earlier!: EarlierPictures;

  static getDefaultState(sceneStateId: string): OnionSkinShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "onion_skin",
      name: "onion_skin_" + getCount(sceneStateId),
      copies: 5,
      spacing: 5,
      opacity: 0.6,
      falloff: 1,
      tint: "#ff0f4b",
      tintStrength: 0,
      front: false,
    };
  }

  buildShader(): void {
    super.buildShader();
    this.earlier = new EarlierPictures(this.sceneStateId);
    setReach(this.shader, () =>
      this._state.visible ? this.getCopies().map(({ place }) => place) : [],
    );
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return Object.fromEntries(
      Array.from({ length: MOST_COPIES }, (_, i) => [
        textureName(i),
        Texture.EMPTY.source,
      ]),
    );
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      uCount: { value: 0, type: "i32" },
      uPlaces: {
        value: new Float32Array(4 * MOST_COPIES),
        type: "vec4<f32>",
        size: MOST_COPIES,
      },
      uLooks: {
        value: new Float32Array(4 * MOST_COPIES),
        type: "vec4<f32>",
        size: MOST_COPIES,
      },
      uTint: { value: this.getTint(), type: "vec4<f32>" },
      uFront: { value: this.getFront(), type: "i32" },
    };
  }

  updateUniforms(): void {
    super.updateUniforms();
    this.uniforms.uniforms.uTint = this.getTint();
    this.uniforms.uniforms.uFront = this.getFront();
  }

  /** A signal can give any number, and only whole ones make sense here. */
  private getCount(): number {
    return between(1, Math.round(this.getFieldValue("copies")), MOST_COPIES);
  }

  private getSpacing(): number {
    return Math.max(1, Math.round(this.getFieldValue("spacing")) || 1);
  }

  /** The colour, and how much of it. */
  private getTint(): number[] {
    const { red, green, blue } = new Color(this.getFieldValue("tint"));
    return [red, green, blue, between(0, this.getFieldValue("tintStrength"), 1)];
  }

  private getFront(): number {
    return this.getFieldBoolean("front") ? 1 : 0;
  }

  /** Those that are seen now, the newest first. */
  private getCopies() {
    const count = this.getCount();
    return this.earlier.get(count * this.getSpacing()).slice(0, count);
  }

  protected draw(
    filterManager: FilterSystem,
    input: Texture,
    output: RenderSurface,
    clearMode: boolean,
  ): void {
    const uniforms = this.uniforms.uniforms as {
      uCount: number;
      uPlaces: Float32Array;
      uLooks: Float32Array;
    };
    const { resources } = this.shader;
    const copies = this._state.visible ? this.getCopies() : [];
    const life = this.getCount() * this.getSpacing();
    const opacity = between(0, this.getFieldValue("opacity"), 1);
    const falloff = between(0, this.getFieldValue("falloff"), 1);
    uniforms.uCount = copies.length;
    copies.forEach(({ texture, used, place, stepsAgo }, i) => {
      resources[textureName(i)] = texture.source;
      const [x, y] = [place.x - this.start.x, place.y - this.start.y];
      uniforms.uPlaces.set([x, y, place.width, place.height], 4 * i);
      const seen = opacity * (1 - (falloff * stepsAgo) / life);
      const pixel = place.width / (used[0] * texture.source.pixelWidth);
      uniforms.uLooks.set([...used, seen, pixel], 4 * i);
    });

    if (this._state.visible) {
      this.earlier.keep(
        filterManager,
        input,
        this.start,
        this.drawnPlace,
        this.getSpacing(),
        this.getCount(),
      );
    }
    this.drawAlsoAt(copies.map(({ place }) => place), input);
    filterManager.applyFilter(this.shader, input, output, clearMode);
    // A shader mustn't have a texture that is destroyed.
    copies.forEach((_, i) => {
      resources[textureName(i)] = Texture.EMPTY.source;
    });
  }

  /** The layer may be elsewhere by now. */
  private drawAlsoAt(places: Rectangle[], input: Texture): void {
    const all = this.drawnPlace.clone();
    for (const place of places) all.enlarge(place);
    const { width, height } = input.frame;
    all.fit(new Rectangle(this.start.x, this.start.y, width, height));
    (this.uniforms.uniforms.uDrawn as Float32Array).set([
      all.x - this.start.x,
      all.y - this.start.y,
      all.width,
      all.height,
    ]);
  }

  tick(time: any, loop: boolean): void {
    super.tick(time, loop);
    // What is switched off keeps nothing. A layer that a signal hides comes back in a moment.
    const layer = this.getOwnLayer()?._state;
    const isHidden =
      layer && !layer.visible && !layer.signaledFields?.["visible"];
    if (!this._state.visible || isHidden) {
      this.earlier.clear();
    }
  }

  unbind(): void {
    super.unbind();
    this.earlier.destroy();
  }
}
