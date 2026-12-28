import { type Bounds, type Container, type Filter, Rectangle } from "pixi.js";
import type { ShaderLayer } from "../layers/shaders/shader_layer.js";

/** For shaders that draw elsewhere than where the thing is that they are on: where that is now, in the scene. */
const reaches = new WeakMap<Filter, () => Rectangle[]>();

/** All of the scene, wherever a layer is and however it is scaled and turned. PixiJS cuts it off at the scene's edges. */
const EVERYWHERE = new Rectangle(-1e12, -1e12, 2e12, 2e12);

export const setReach = (filter: Filter, reach: () => Rectangle[]): void => {
  reaches.set(filter, reach);
};

/** Makes `bounds` large enough for what these shaders draw elsewhere. */
export const addReach = (filters: readonly Filter[], bounds: Bounds): void => {
  for (const filter of filters) {
    for (const place of reaches.get(filter)?.() ?? []) {
      // What is hidden or has no size is at 0, 0, and nothing is there.
      if (bounds.width <= 0 || bounds.height <= 0) bounds.clear();
      bounds.addRect(place);
    }
  }
};

export const filtersOf = ({ filters }: Container): Filter[] =>
  [filters ?? []].flat() as Filter[];

/**
 * Puts the shaders that are visible on `container`. A hidden one isn't there at all, so it takes no time and no room.
 * PixiJS draws only where the thing itself is, unless it is told otherwise.
 */
export const setFilters = (
  container: Container,
  shaders: readonly ShaderLayer[],
): void => {
  const filters = shaders
    .filter(({ _state }) => _state.visible)
    .map(({ shader }) => shader);
  container.filters = filters;
  const area = filters.some((filter) => reaches.has(filter)) ? EVERYWHERE : undefined;
  if (container.filterArea !== area) container.filterArea = area;
};
