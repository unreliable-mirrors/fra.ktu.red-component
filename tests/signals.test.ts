import { beforeEach, describe, expect, spyOn, test } from "bun:test";
import { getAvailableSignals, LfoModulator } from "../dist/index.js";
import { newScene } from "./support/scene.ts";

// The library writes to the console each time it reads a signal of the scene.
spyOn(console, "log").mockImplementation(() => {});

let scene: ReturnType<typeof newScene>;
beforeEach(() => {
  scene = newScene();
});

const signal = (name: string) => {
  const found = getAvailableSignals(scene.id).find((s) => s.name === name);
  if (!found) throw new Error(`No signal ${name}`);
  return found;
};

describe("signals of every scene", () => {
  test("are always there", () => {
    expect(getAvailableSignals(scene.id).map((s) => s.name)).toEqual([
      "scene.width",
      "scene.height",
      "scene.mouseX",
      "scene.mouseY",
      "scene.elapsedTime",
      "scene.elapsedRatio",
    ]);
  });

  test("size", () => {
    expect(signal("scene.width").getValue()).toBe(200);
    expect(signal("scene.height").getValue()).toBe(100);
  });

  test("the mouse, from 0 to 1 and never outside", () => {
    scene.store.setStore("instances.scene.mouseX", 50);
    scene.store.setStore("instances.scene.mouseY", 75);
    expect(signal("scene.mouseX").getValue()).toBe(0.25);
    expect(signal("scene.mouseY").getValue()).toBe(0.75);
    scene.store.setStore("instances.scene.mouseX", -5);
    scene.store.setStore("instances.scene.mouseY", 500);
    expect(signal("scene.mouseX").getValue()).toBe(0);
    expect(signal("scene.mouseY").getValue()).toBe(1);
  });

  test("time, in seconds and as a part of the scene", () => {
    scene.setTime(2.5);
    expect(signal("scene.elapsedTime").getValue()).toBe(2.5);
    expect(signal("scene.elapsedRatio").getValue()).toBe(0.25);
  });

  test("0 while the scene isn't there yet", () => {
    for (const { getValue } of getAvailableSignals("nothing")) {
      expect(getValue()).toBe(0);
    }
  });
});

describe("signals that the scene defines", () => {
  beforeEach(() => scene.store.setStore("scene.signals", ["volume"]));

  test("have the value that the app gives them", () => {
    scene.store.setStore("signals.volume", { value: 0.7 });
    expect(signal("signal.volume").getValue()).toBe(0.7);
  });

  test("are 0 while they have none", () => {
    expect(signal("signal.volume").getValue()).toBe(0);
    scene.store.setStore("signals.volume", {});
    expect(signal("signal.volume").getValue()).toBe(0);
  });

  test("follow the modulator that stands in for them", () => {
    const modulator = lfo();
    modulator.value = 0.3;
    scene.store.setStore("signals.volume", { emulator: modulator.id });
    expect(signal("signal.volume").getValue()).toBe(0.3);
    scene.store.setStore("signals.volume.value", 0);
    expect(signal("signal.volume").getValue()).toBe(0);
  });

  // Known bug: it throws, in every frame.
  test.failing("are 0 once the modulator that stood in is gone", () => {
    scene.store.setStore("signals.volume", { emulator: 404 });
    expect(signal("signal.volume").getValue()).toBe(0);
  });
});

const lfo = () => {
  const modulator = new LfoModulator(scene.id, {
    ...LfoModulator.getDefaultState(scene.id),
    id: 1,
    name: "lfo_1",
  });
  scene.store.getStore("instances.scene.modulators").push(modulator);
  return modulator;
};

test("modulators are signals, and say when they change", () => {
  const modulator = lfo();
  modulator.value = 0.4;
  modulator.changed = true;
  expect(signal("modulator.lfo_1").getValue()).toBe(0.4);
  expect(signal("modulator.lfo_1").changed).toBe(true);
});
