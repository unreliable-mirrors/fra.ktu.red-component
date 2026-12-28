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
    const matrix = this.uniforms.uniforms[this.matrixUniform] as Matrix;
    const tint = this.uniforms.uniforms.uOtherTint as Float32Array;
    const sprite = this.getOtherLayer()?.mainSprite;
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
      this.shader.resources[this.textureUniform] = Texture.EMPTY.source;
      return;
    }

    filterManager
      .calculateSpriteMatrix(matrix, sprite)
      .prepend(texture.textureMatrix.mapCoord);
    this.shader.resources[this.textureUniform] = texture.source;
    tint.set(new Color(sprite.tint).toRgbArray());
  }

  private getOtherLayer(): DisplayLayer | undefined {
    const layerId = this.getFieldValue(this.layerField);
    if (layerId === undefined) {
      return undefined;
    }
    return DataStore.getInstance().getStore(
      "instances." + this.sceneStateId + ".layers.!" + layerId,
    );
  }
}
