import { Rectangle, type Texture } from "pixi.js";
import { setReach } from "../../helpers/reach.js";
import { ShaderLayer } from "./shader_layer.js";

/** What a shader keeps of earlier drawings. */
export type Memory = {
  /** Frees everything. It can be used again. */
  clear(): void;
  destroy(): void;
};

/** A shader that keeps something of earlier drawings, and shows it. */
export abstract class RememberingShader extends ShaderLayer {
  protected memory!: Memory;

  protected abstract createMemory(): Memory;

  /** Where in the scene it draws something of that now. The layer may be elsewhere by now. */
  protected abstract getEarlierPlaces(): Rectangle[];

  buildShader(): void {
    super.buildShader();
    this.memory = this.createMemory();
    setReach(this.shader, () => this.getEarlierPlaces());
  }

  /** When it is shown again it begins without any memory, like one that was just added. */
  onStateChange(): void {
    super.onStateChange();
    if (!this._state.visible) this.memory.clear();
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
    if (isHidden) this.memory.clear();
  }

  unbind(): void {
    super.unbind();
    this.memory.destroy();
  }
}
