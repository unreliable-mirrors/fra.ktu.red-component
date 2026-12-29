import {
  Color,
  type FilterSystem,
  Matrix,
  Texture,
  TextureSource,
  type UniformData,
} from "pixi.js";
import { DataStore } from "../../ktu/ui/core/data_store.js";
import type { DisplayLayer } from "../display/display_layer.js";
import { ShaderLayer } from "./shader_layer.js";

export const findLayer = (
  sceneStateId: string,
  layerId: number | null | undefined,
): DisplayLayer | undefined =>
  layerId == null
    ? undefined
    : DataStore.getInstance().getStore("instances." + sceneStateId + ".layers.!" + layerId);

/**
 * The picture of a layer. `matrix` then turns a place in the picture that a shader gets into one in that of the layer, and
 * `tint` is what its colours have to be multiplied by. Without a layer, or before its picture is there, it is an empty one.
 */
export const readOtherLayer = (
  filterManager: FilterSystem,
  layer: DisplayLayer | undefined,
  matrix: Matrix,
  tint: Float32Array,
): TextureSource => {
  const sprite = layer?.mainSprite;
  const texture = sprite?.texture;

  // No layer is chosen, it was removed, or its picture isn't there yet.
  if (
    !sprite ||
    !texture ||
    texture === Texture.EMPTY ||
    texture.destroyed ||
    !texture.source ||
    texture.source.destroyed
  ) {
    matrix.identity();
    tint.fill(1);
    return Texture.EMPTY.source;
  }

  filterManager
    .calculateSpriteMatrix(matrix, sprite)
    .prepend(texture.textureMatrix.mapCoord);
  tint.set(new Color(sprite.tint).toRgbArray());
  return texture.source;
};

/** A shader that also reads the picture of another layer, where that layer is in the scene. */
export abstract class OtherLayerShader extends ShaderLayer {
  /** The field that has the id of the other layer. */
  abstract layerField: string;
  /** The uniform for its picture. */
  abstract textureUniform: string;
  /** The uniform that turns a place in the shader's own picture into one in the other layer's. */
  abstract matrixUniform: string;

  protected place(filterManager: FilterSystem, input: Texture): void {
    super.place(filterManager, input);
    this.placeOtherLayer(filterManager);
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      [this.matrixUniform]: { value: new Matrix(), type: "mat3x3<f32>" },
      // The picture of a background is white, and only this gives it its colour.
      uOtherTint: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" },
    };
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { [this.textureUniform]: Texture.EMPTY.source };
  }

  private placeOtherLayer(filterManager: FilterSystem): void {
    const { uniforms } = this.uniforms;
    this.shader.resources[this.textureUniform] = readOtherLayer(
      filterManager,
      findLayer(this.sceneStateId, this.getFieldValue(this.layerField)),
      uniforms[this.matrixUniform] as Matrix,
      uniforms.uOtherTint as Float32Array,
    );
  }
}
