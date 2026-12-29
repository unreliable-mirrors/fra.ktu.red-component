import { Filter, type FilterSystem, Rectangle, Texture, type TextureSource } from "pixi.js";
import { setReach } from "../../helpers/reach.js";
import { DataStore } from "../../ktu/ui/core/data_store.js";
import type { DisplayLayer } from "../display/display_layer.js";
import vertex from "./fill.vert?raw";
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
  private passes: Filter[] = [];
  /** The true picture is to be seen at once. */
  private startsAgain = false;
  /** The layers whose picture was there already. */
  private arrived = new Set<number>();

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

  /** `refresh` was asked for. */
  reTime(): void {
    super.reTime();
    this.startsAgain = true;
  }

  protected getSceneSize(): [width: number, height: number] {
    const store = DataStore.getInstance();
    return [
      store.getStore(this.sceneStateId + ".width"),
      store.getStore(this.sceneStateId + ".height"),
    ];
  }

  /**
   * For drawing into a texture, with a uniform `uUsed` of two numbers. The code counts the pixels that it draws with
   * `gl_FragCoord`, from the upper left corner on.
   */
  protected createPass(fragment: string, textures: string[]): Filter {
    const pass = Filter.from({
      gl: { vertex, fragment },
      resources: {
        uniforms: this.uniforms,
        ...Object.fromEntries(textures.map((name) => [name, Texture.EMPTY.source])),
      },
    });
    this.passes.push(pass);
    return pass;
  }

  /** Draws as many pixels of `drawn` as `used` says, or all. */
  protected drawPass(
    filterManager: FilterSystem,
    pass: Filter,
    input: Texture,
    drawn: Texture,
    textures: Record<string, TextureSource | undefined>,
    used: number[] = [drawn.width, drawn.height],
  ): void {
    this.uniforms.uniforms.uUsed = used;
    for (const name in textures) {
      pass.resources[name] = textures[name] ?? Texture.EMPTY.source;
    }
    filterManager.applyFilter(pass, input, drawn, true);
    // A shader mustn't have a texture that is destroyed.
    for (const name in textures) pass.resources[name] = Texture.EMPTY.source;
  }

  /** Whether the picture of a layer is there only now. Until then nothing was seen of it. */
  private somethingArrived(): boolean {
    const own = this.getOwnLayer();
    const layers: DisplayLayer[] = own
      ? [own]
      : (DataStore.getInstance().getStore("instances." + this.sceneStateId + ".layers") ?? []);
    const before = this.arrived;
    this.arrived = new Set(
      layers
        .filter(
          ({ id, mainSprite }) =>
            before.has(id) || (mainSprite && mainSprite.texture !== Texture.EMPTY && mainSprite.texture.width > 0),
        )
        .map(({ id }) => id),
    );
    return [...this.arrived].some((id) => !before.has(id));
  }

  /** To be asked once in each drawing: whether the true picture has to be seen at once, and what was kept is of no use. */
  protected hasToStartAgain(): boolean {
    const startsAgain = this.somethingArrived() || this.startsAgain;
    this.startsAgain = false;
    return startsAgain;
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
    for (const pass of this.passes) pass.destroy();
    this.passes = [];
  }
}
