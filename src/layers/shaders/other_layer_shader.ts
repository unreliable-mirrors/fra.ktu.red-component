import {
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

  buildShader(): void {
    super.buildShader();
    const filter = this.shader;
    // Only while it is drawn are the size of what it is drawn on, and the places of all layers, known and up to date.
    filter.apply = (filterManager, input, output, clearMode) => {
      this.placeOtherLayer(filterManager);
      filterManager.applyFilter(filter, input, output, clearMode);
    };
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      [this.matrixUniform]: { value: new Matrix(), type: "mat3x3<f32>" },
    };
  }

  getExtraTextures(): { [key: string]: TextureSource } {
    return { [this.textureUniform]: Texture.EMPTY.source };
  }

  private placeOtherLayer(filterManager: FilterSystem): void {
    const matrix = this.uniforms.uniforms[this.matrixUniform] as Matrix;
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
      this.shader.resources[this.textureUniform] = Texture.EMPTY.source;
      return;
    }

    filterManager
      .calculateSpriteMatrix(matrix, sprite)
      .prepend(texture.textureMatrix.mapCoord);
    this.shader.resources[this.textureUniform] = texture.source;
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
