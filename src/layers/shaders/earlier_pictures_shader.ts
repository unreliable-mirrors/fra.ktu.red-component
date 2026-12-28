import { Rectangle, type Texture } from "pixi.js";
import { EarlierPictures } from "../../helpers/earlier_pictures.js";
import { setReach } from "../../helpers/reach.js";
import { ShaderLayer } from "./shader_layer.js";

/** A shader that shows something of the pictures that it got before. */
export abstract class EarlierPicturesShader extends ShaderLayer {
  protected earlier!: EarlierPictures;

  /** Where in the scene it draws something of them now. The layer may be elsewhere by now. */
  protected abstract getEarlierPlaces(): Rectangle[];

  buildShader(): void {
    super.buildShader();
    this.earlier = new EarlierPictures(this.sceneStateId);
    setReach(this.shader, () => this.getEarlierPlaces());
  }

  /** When it is shown again it begins without any earlier pictures, like one that was just added. */
  onStateChange(): void {
    super.onStateChange();
    if (!this._state.visible) this.earlier.clear();
  }

  /** To be called in `draw`, before it draws. */
  protected drawAlsoAt(places: Rectangle[], input: Texture): void {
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
    // On a layer that is switched off it keeps nothing. One that a signal hides comes back in a moment.
    const layer = this.getOwnLayer()?._state;
    const isHidden =
      layer && !layer.visible && !layer.signaledFields?.["visible"];
    if (isHidden) this.earlier.clear();
  }

  unbind(): void {
    super.unbind();
    this.earlier.destroy();
  }
}
