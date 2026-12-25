import { DataStore, EventDispatcher } from "../../dist/index.js";

const SCENE = "scene";

/** A new store, with an empty scene in it and nobody listening. */
export const newScene = () => {
  DataStore._instance = new DataStore();
  EventDispatcher._instance = new EventDispatcher();
  const store = DataStore.getInstance();
  store.setStore(SCENE, {
    name: SCENE,
    width: 200,
    height: 100,
    duration: 10,
    layers: [],
    shaders: [],
    modulators: [],
    signals: [],
    assets: {},
    counter: 0,
  });
  store.setStore(`instances.${SCENE}`, {
    layers: [],
    shaders: [],
    modulators: [],
    elapsedTime: 0,
    mouseX: 0,
    mouseY: 0,
  });
  return {
    store,
    id: SCENE,
    setTime: (seconds: number) =>
      store.setStore(`instances.${SCENE}.elapsedTime`, seconds * 1000),
  };
};
