import { EarlierPictures } from "../../helpers/earlier_pictures.js";
import { RememberingShader } from "./remembering_shader.js";

/** A shader that shows something of the pictures that it got before. */
export abstract class EarlierPicturesShader extends RememberingShader {
  protected earlier!: EarlierPictures;

  protected createMemory(): EarlierPictures {
    this.earlier = new EarlierPictures(this.sceneStateId);
    return this.earlier;
  }
}
