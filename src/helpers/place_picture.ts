import type { Application } from "pixi.js";
import type { DisplayLayer } from "../layers/display/display_layer.js";
import { DataStore } from "../ktu/ui/core/data_store.js";

/**
 * Puts the picture of a layer where its fields say. The anchor is a point of the picture, from 0, 0 at its upper left corner
 * to 1, 1: pan is where that point is in the scene, and the picture is scaled, turned and flipped around it.
 */
export const placePicture = (layer: DisplayLayer): void => {
  const { mainSprite } = layer;
  const { canvas } = DataStore.getInstance().getStore(
    "application",
  ) as Application;
  mainSprite.anchor.set(
    layer.getFieldValue("anchorX"),
    layer.getFieldValue("anchorY"),
  );
  mainSprite.x = canvas.width * layer.getFieldValue("panX");
  mainSprite.y = canvas.height * layer.getFieldValue("panY");

  mainSprite.scale.x = 1;
  mainSprite.scale.y = 1;

  if (mainSprite.width > 0 && mainSprite.height > 0) {
    if (layer.getFieldBoolean("fillCanvas")) {
      const imageAspect = mainSprite.width / mainSprite.height;
      const canvasAspect = canvas.width / canvas.height;
      if (imageAspect > canvasAspect) {
        mainSprite.height = canvas.height * layer.getFieldValue("scale");
        mainSprite.scale.x = mainSprite.scale.y;
      } else {
        mainSprite.width = canvas.width * layer.getFieldValue("scale");
        mainSprite.scale.y = mainSprite.scale.x;
      }
    } else if (mainSprite.width < mainSprite.height) {
      mainSprite.width = canvas.width * layer.getFieldValue("scale");
      mainSprite.scale.y = mainSprite.scale.x;
    } else {
      mainSprite.height = canvas.height * layer.getFieldValue("scale");
      mainSprite.scale.x = mainSprite.scale.y;
    }
  }

  mainSprite.scale.x *= layer.getFieldValue("hFlip") ? -1 : 1;
  mainSprite.scale.y *= layer.getFieldValue("vFlip") ? -1 : 1;

  mainSprite.rotation =
    layer.getFieldValue("rotation") +
    (layer.getFieldValue("angle") * Math.PI) / 180;

  mainSprite.visible = layer.getFieldBoolean("visible");
};
