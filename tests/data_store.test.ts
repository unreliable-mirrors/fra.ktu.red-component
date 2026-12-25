import { beforeEach, describe, expect, test } from "bun:test";
import { DataStore, EventDispatcher } from "../dist/index.js";

let store: DataStore;
let events: EventDispatcher;
beforeEach(() => {
  store = DataStore._instance = new DataStore();
  events = EventDispatcher._instance = new EventDispatcher();
});

const listen = (key: string, event = "update") => {
  const heard: unknown[] = [];
  const listener = (value: unknown) => heard.push(value);
  events.addEventListener(key, event, listener);
  return { heard, listener };
};

describe("DataStore", () => {
  test("gives back what was set, and makes what lies between", () => {
    store.setStore("scene.size.width", 200);
    expect(store.getStore("scene.size.width")).toBe(200);
    expect(store.getStore("scene")).toEqual({ size: { width: 200 } });
  });

  test("gives nothing for what isn't there", () => {
    store.setStore("scene", { layers: [{ id: 1 }] });
    expect(store.getStore("nothing")).toBeUndefined();
    expect(store.getStore("scene.width.more")).toBeUndefined();
    expect(store.getStore("scene.layers.!2")).toBeUndefined();
    expect(store.getStore("scene.layers.!2.name")).toBeUndefined();
    expect(store.getStore("scene.layers.#3.name")).toBeUndefined();
  });

  test("keeps values that count as false", () => {
    store.setStore("scene", { x: 0, visible: false, name: "", layer: null });
    expect(store.getStore("scene.x")).toBe(0);
    expect(store.getStore("scene.visible")).toBe(false);
    expect(store.getStore("scene.name")).toBe("");
    expect(store.getStore("scene.layer")).toBeNull();
  });

  test("finds things in lists by id and by place", () => {
    store.setStore("scene", {
      layers: [
        { id: 7, name: "first" },
        { id: 3, name: "second", shaders: [{ id: 12, type: "blur" }] },
      ],
    });
    expect(store.getStore("scene.layers.!3.name")).toBe("second");
    expect(store.getStore("scene.layers.#0.name")).toBe("first");
    expect(store.getStore("scene.layers.!3.shaders.!12.type")).toBe("blur");
  });

  test("is one for everybody", () => {
    expect(DataStore.getInstance()).toBe(store);
  });

  test("tells who listens to the key and to what lies in it", () => {
    const scene = listen("scene");
    const width = listen("scene.width");
    const other = listen("scenery");
    store.setStore("scene", { width: 200 });
    expect(scene.heard).toEqual([{ width: 200 }]);
    expect(width.heard).toEqual([200]);
    expect(other.heard).toEqual([]);
  });

  test("doesn't tell who listens to what lies around it", () => {
    const scene = listen("scene");
    store.setStore("scene.width", 200);
    expect(scene.heard).toEqual([]);
  });

  test("tells who listens to one thing in a list only through touchIds", () => {
    const layer = listen("scene.layers.!7");
    store.setStore("scene", { layers: [{ id: 7 }] });
    expect(layer.heard).toEqual([]);
    store.touchIds("scene.layers");
    expect(layer.heard).toEqual([{ id: 7 }]);
  });

  // Known bug: once through each key between them that has a listener, so it doubles with each level.
  test.failing("tells everybody once", () => {
    listen("a.b");
    const deep = listen("a.b.c");
    store.setStore("a", { b: { c: 1 } });
    expect(deep.heard).toEqual([1]);
  });
});

describe("EventDispatcher", () => {
  test("tells only who listens to that event", () => {
    const update = listen("scene", "update");
    const change = listen("scene", "change");
    events.dispatchEvent("scene", "change", 5);
    expect(update.heard).toEqual([]);
    expect(change.heard).toEqual([5]);
  });

  test("stops telling who no longer listens, and forgets the key", () => {
    const first = listen("scene");
    const second = listen("scene");
    events.removeEventListener("scene", "update", first.listener);
    events.dispatchEvent("scene", "update", 1);
    expect(first.heard).toEqual([]);
    expect(second.heard).toEqual([1]);
    events.removeEventListener("scene", "update", second.listener);
    expect(events.listenerKeys()).toEqual([]);
  });

  test("minds nobody listening, and removing somebody who isn't there", () => {
    events.dispatchEvent("scene", "update", 1);
    events.removeEventListener("scene", "update", () => {});
    const { heard } = listen("scene");
    events.removeEventListener("scene", "update", () => {});
    events.dispatchEvent("scene", "update", 2);
    expect(heard).toEqual([2]);
  });

  test("tells everybody, also when one of them stops listening meanwhile", () => {
    const once = () => events.removeEventListener("scene", "update", once);
    events.addEventListener("scene", "update", once);
    const { heard } = listen("scene");
    events.dispatchEvent("scene", "update", 1);
    expect(heard).toEqual([1]);
  });
});
