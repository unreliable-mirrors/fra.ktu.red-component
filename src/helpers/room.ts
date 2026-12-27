import { Bounds, type Container, type Rectangle } from "pixi.js";
import { addReach, filtersOf } from "./reach.js";

const all = new Bounds();
const one = new Bounds();

/** How much room the shaders on it need around it. */
const roomAround = (layer: Container): number =>
  filtersOf(layer).reduce((sum, { padding }) => sum + padding, 0);

/**
 * What is on the stage, with the strokes and shadows around it, and with the copies that an Onion Skin leaves elsewhere.
 * Nothing if there are none of these, as PixiJS knows the rest.
 */
const getBounds = (stage: Container): Rectangle | undefined => {
  if (
    !stage.children.some(
      (child) => child.visible && (roomAround(child) > 0 || child.filterArea),
    )
  ) {
    return undefined;
  }
  all.clear();
  for (const child of stage.children) {
    if (!child.visible) continue;
    child.getFastGlobalBounds(true, one);
    addReach(filtersOf(child), one);
    if (one.width > 0 && one.height > 0) {
      one.pad(roomAround(child));
      all.addBounds(one);
    }
  }
  return all.isValid ? all.rectangle : undefined;
};

/**
 * A shader on the whole scene draws only where something is. PixiJS doesn't count what other shaders draw around a layer,
 * so without this a shadow would be cut off at the edges of its layer.
 */
export const countRoomAroundLayers = (stage: Container): void => {
  // It asks for this each time it draws.
  Object.defineProperty(stage, "boundsArea", {
    get: () => getBounds(stage),
    configurable: true,
  });
};
