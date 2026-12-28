import {
  Application,
  BufferImageSource,
  Color,
  Graphics,
  Point,
  Sprite,
  Texture,
  Ticker,
} from "pixi.js";
import { DisplayLayer, type DisplayLayerState } from "./display_layer.js";
import { DataStore } from "../../index.js";
import { getCount } from "../../helpers/ids.js";
import { getFunColor } from "../../helpers/sparkle.js";

export type BackgroundLayerState = DisplayLayerState & {
  color: string;
};

export class BackgroundLayer extends DisplayLayer {
  declare _state: BackgroundLayerState;
  backgroundSize: Point;

  /** @deprecated Nothing is drawn with it any more. */
  graphics: Graphics;
  declare mainSprite: Sprite;
  /** One pixel, and there once the colour has been see-through. */
  private seeThroughPixel?: Texture<BufferImageSource>;

  static getDefaultState(
    sceneStateId: string,
    color?: string,
  ): BackgroundLayerState {
    return {
      ...DisplayLayer.getDefaultState(sceneStateId),
      type: "background",
      name: "background_" + getCount(sceneStateId),
      color: color || getFunColor(),
    };
  }

  constructor(
    sceneStateId: string,
    state: BackgroundLayerState,
    owner: string,
  ) {
    super(sceneStateId, state, owner);
    // One white pixel, which all share and which PixiJS never destroys.
    this.mainSprite = new Sprite(Texture.WHITE);
    this.graphics = new Graphics();

    const application = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    application.stage.addChild(this.mainSprite);

    this.backgroundSize = new Point(
      application.canvas.width,
      application.canvas.height,
    );
  }

  tick(time: Ticker, loop: boolean): void {
    super.tick(time, loop);
    const application = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    if (
      this.backgroundSize.x != application.canvas.width ||
      this.backgroundSize.y != application.canvas.height
    ) {
      this.backgroundSize = new Point(
        application.canvas.width,
        application.canvas.height,
      );
      this.repaint();
    }
  }

  innerRepaint() {
    this.mainSprite.setSize(this.backgroundSize.x, this.backgroundSize.y);
    // Another colour or size needs no new texture.
    const color = new Color(this.getFieldValue("color"));
    if (color.alpha === 1) {
      this.mainSprite.texture = Texture.WHITE;
      this.mainSprite.tint = color.toNumber();
    } else {
      this.mainSprite.texture = this.paintSeeThroughPixel(color);
      this.mainSprite.tint = 0xffffff;
    }
    this.mainSprite.visible = this._state.visible;
  }

  unbind(): void {
    super.unbind();
    this.seeThroughPixel?.destroy(true);
    this.seeThroughPixel = undefined;
  }

  /**
   * A tint has only whole steps for the colour before it is multiplied by alpha. Trails are kept in floats, and would show
   * that it isn't the same as what a texture holds.
   */
  private paintSeeThroughPixel(color: Color): Texture {
    this.seeThroughPixel ??= new Texture({
      source: new BufferImageSource({
        resource: new Uint8Array(4),
        width: 1,
        height: 1,
        alphaMode: "premultiplied-alpha",
      }),
    });
    const { source } = this.seeThroughPixel;
    // As PixiJS rounds them when it draws.
    const alpha = Math.trunc(color.alpha * 255);
    const [red, green, blue] = color
      .toUint8RgbArray()
      .map((channel) => Math.round((channel * alpha) / 255)) as [number, number, number];
    (source.resource as Uint8Array).set([red, green, blue, alpha]);
    source.update();
    return this.seeThroughPixel;
  }
}
