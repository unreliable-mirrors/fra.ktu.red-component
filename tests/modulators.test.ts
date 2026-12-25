import { beforeEach, describe, expect, test } from "bun:test";
import {
  AVAILABLE_MODULATORS,
  CompressorModulator,
  LfoModulator,
  RandomModulator,
  RingModulator,
} from "../dist/index.js";
import { subscribeToModulatorUpdates } from "../dist/managers/modulator_manager.js";
import { newScene } from "./support/scene.ts";

let scene: ReturnType<typeof newScene>;
beforeEach(() => {
  scene = newScene();
});

const CLASSES = {
  lfo: LfoModulator,
  random: RandomModulator,
  ring: RingModulator,
  compressor: CompressorModulator,
};

let nextId = 1;
const make = (type: keyof typeof CLASSES, fields: object = {}): any => {
  const Modulator = CLASSES[type] as any;
  const id = nextId++;
  const modulator = new Modulator(scene.id, {
    ...Modulator.getDefaultState(scene.id),
    id,
    name: `${type}_${id}`,
    ...fields,
  });
  scene.store.getStore("scene.modulators").push(modulator._state);
  scene.store.getStore("instances.scene.modulators").push(modulator);
  return modulator;
};

const valueAt = (modulator: any, seconds: number): number => {
  scene.setTime(seconds);
  modulator.tick();
  return modulator.value;
};

describe("every modulator", () => {
  test("is tested here", () => {
    expect(Object.keys(CLASSES).sort()).toEqual(
      [...AVAILABLE_MODULATORS].sort(),
    );
  });

  for (const type of AVAILABLE_MODULATORS) {
    test(`${type} has its type and a new name by default`, () => {
      const first = CLASSES[type].getDefaultState(scene.id);
      const second = CLASSES[type].getDefaultState(scene.id);
      expect(first.type).toBe(type);
      expect(first.name).toBe(`${type}_1`);
      expect(second.name).toBe(`${type}_2`);
    });
  }

  test("multiplies by its factor and adds its offset", () => {
    const fields = { valueA: 3, factor: 2, offset: -1 };
    expect(valueAt(make("ring", fields), 0)).toBe(5);
  });

  test("takes a field from a signal", () => {
    const ring = make("ring", {
      valueA: 3,
      signaledFields: { valueA: "scene.elapsedTime" },
    });
    expect(valueAt(ring, 4)).toBe(4);
  });

  test("takes a field from another modulator, and 0 from one that is gone", () => {
    const source = make("ring", { valueA: 6 });
    const signaledFields = { valueA: `modulator.${source.name}` };
    const ring = make("ring", { signaledFields });
    valueAt(source, 0);
    expect(valueAt(ring, 0)).toBe(6);
    scene.store.setStore("instances.scene.modulators", [ring]);
    expect(valueAt(ring, 0)).toBe(0);
  });

  test("says whether its value changed", () => {
    const ring = make("ring", { valueA: 3 });
    valueAt(ring, 0);
    expect(ring.changed).toBe(true);
    valueAt(ring, 1);
    expect(ring.changed).toBe(false);
  });

  test("keeps its value while it doesn't run", () => {
    const lfo = make("lfo", { waveform: "sawtooth" });
    valueAt(lfo, 0.25);
    lfo._state.running = false;
    expect(valueAt(lfo, 0.75)).toBe(0.25);
    expect(lfo.changed).toBe(false);
  });

  test("is 0 rather than not a number", () => {
    expect(valueAt(make("ring", { valueA: "nothing" }), 0)).toBe(0);
  });

  test("remembers its last 100 values", () => {
    const lfo = make("lfo", { waveform: "sawtooth", hz: 0.001 });
    for (let second = 0; second < 120; second++) {
      valueAt(lfo, second);
    }
    expect(lfo.valueLog).toHaveLength(100);
    expect(lfo.valueLog.at(-1)).toBeCloseTo(0.119);
  });

  test("lets go of every field that follows it when it is removed", () => {
    const lfo = make("lfo");
    const follows = () => ({
      signaledFields: {
        x: `modulator.${lfo.name}`,
        y: "scene.mouseY",
      },
    });
    const layer = { id: 1, ...follows(), shaders: [{ id: 2, ...follows() }] };
    const shader = { id: 3, ...follows() };
    scene.store.setStore("scene.layers", [layer]);
    scene.store.setStore("scene.shaders", [shader]);
    const ring = make("ring", follows());
    lfo.unbind();
    for (const thing of [layer, layer.shaders[0], shader, ring._state]) {
      expect(thing.signaledFields).toEqual({ y: "scene.mouseY" });
    }
  });
});

describe("when another scene takes the place of the one that is open", () => {
  const sceneWith = (modulator: object, layerFields: object = {}) => ({
    ...scene.store.getStore(scene.id),
    layers: [
      {
        id: 10,
        signaledFields: { panX: "modulator.lfo_1" },
        shaders: [{ id: 11, signaledFields: { radius: "modulator.lfo_1" } }],
        ...layerFields,
      },
    ],
    shaders: [{ id: 12, signaledFields: { radius: "modulator.lfo_1" } }],
    modulators: [
      { ...LfoModulator.getDefaultState("other"), name: "lfo_1", ...modulator },
      {
        ...RingModulator.getDefaultState("other"),
        id: 21,
        name: "ring_2",
        signaledFields: { valueA: "modulator.lfo_1" },
      },
    ],
  });
  const instances = (): any[] =>
    scene.store.getStore("instances.scene.modulators");

  beforeEach(() => {
    scene.store.setStore("application", { ticker: { add() {} } });
    subscribeToModulatorUpdates(scene.id);
  });

  for (const [ids, id] of Object.entries({ "other ids": 20, "the same ids": 1 })) {
    test(`its fields still follow a modulator with a name of before, with ${ids}`, () => {
      scene.store.setStore(scene.id, sceneWith({ id: 1 }));
      const opened = sceneWith({ id });
      const asOpened = structuredClone(opened);
      scene.store.setStore(scene.id, opened);
      expect(opened).toEqual(asOpened);
    });

    test(`its modulators have their own values, with ${ids}`, () => {
      scene.store.setStore(scene.id, sceneWith({ id: 1, offset: 1 }));
      const opened = sceneWith({ id, offset: 5, hz: 3 });
      scene.store.setStore(scene.id, opened);
      expect(instances().map((modulator) => modulator._state)).toEqual(
        opened.modulators,
      );
      // Not only alike: what is changed from now on has to count.
      opened.modulators[0]!.offset = 7;
      expect(instances()[0].getFieldValue("offset")).toBe(7);
    });
  }

  test("nothing changes for a modulator that stays", () => {
    const opened = sceneWith({ id: 1 });
    scene.store.setStore(scene.id, opened);
    const [lfo] = instances();
    scene.store.touch("scene.modulators");
    expect(instances()[0]).toBe(lfo);
  });

  test("one that is removed lets go of its fields", () => {
    const opened = sceneWith({ id: 1 });
    scene.store.setStore(scene.id, opened);
    opened.modulators.shift();
    scene.store.touch("scene.modulators");
    expect(instances()).toHaveLength(1);
    expect(opened.layers[0]!.signaledFields).toEqual({} as any);
    expect(opened.shaders[0]!.signaledFields).toEqual({} as any);
  });
});

describe("LFO", () => {
  const WAVES = {
    sine: [0.5, 1, 0.5, 0],
    square: [1, 1, 0, 0],
    triangle: [0, 0.5, 1, 0.5],
    sawtooth: [0, 0.25, 0.5, 0.75],
  };

  for (const [waveform, quarters] of Object.entries(WAVES)) {
    // The square's edges are where rounding decides, so it is read a little later.
    const late = waveform === "square" ? 0.01 : 0;

    test(`${waveform} goes around once a second at 1 Hz`, () => {
      const lfo = make("lfo", { waveform });
      quarters.forEach((expected, i) => {
        expect(valueAt(lfo, i / 4 + late)).toBeCloseTo(expected);
        expect(valueAt(lfo, 3 + i / 4 + late)).toBeCloseTo(expected);
      });
    });

    test(`${waveform} follows its speed and phase`, () => {
      const lfo = make("lfo", { waveform, hz: 2, phase: 0.25 });
      quarters.forEach((_, i) => {
        expect(valueAt(lfo, i / 8 + late / 2)).toBeCloseTo(
          quarters[(i + 1) % 4]!,
        );
      });
    });
  }
});

describe("Random", () => {
  test("is the same at the same time, and new after each beat", () => {
    const random = make("random", { salt: 5, hz: 2 });
    const first = valueAt(random, 0.1);
    expect(valueAt(random, 0.4)).toBe(first);
    const second = valueAt(random, 0.6);
    expect(second).not.toBe(first);
    expect(valueAt(random, 0.2)).toBe(first);
    expect(valueAt(make("random", { salt: 5, hz: 2 }), 0.6)).toBe(second);
  });

  test("takes its speed from a signal", () => {
    const signaledFields = { hz: "scene.width" };
    const random = make("random", { salt: 5, hz: 0, signaledFields });
    expect(valueAt(random, 1)).not.toBe(valueAt(random, 0));
  });

  test("differs with its salt, and stays from 0 to 1", () => {
    const values = [1, 2, 3, 4, 5].map((salt) =>
      valueAt(make("random", { salt }), 0),
    );
    expect(new Set(values).size).toBe(5);
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe("Ring", () => {
  const RESULTS = { add: 16, subtract: 8, multiply: 48, divide: 3 };

  for (const [operation, expected] of Object.entries(RESULTS)) {
    test(`can ${operation}`, () => {
      const values = { valueA: 6, aFactor: 2, valueB: 8, bFactor: 0.5 };
      expect(valueAt(make("ring", { operation, ...values }), 0)).toBe(expected);
    });
  }

  test("gives 0 when it divides by 0", () => {
    const fields = { operation: "divide", valueA: 6, valueB: 0 };
    expect(valueAt(make("ring", fields), 0)).toBe(0);
  });
});

describe("Compressor", () => {
  const compress = (signal: number, fields: object = {}) =>
    valueAt(
      make("compressor", { signal, highValue: 0.9, lowValue: 0.1, ...fields }),
      0,
    );

  test("moves what is over and under its cutoff", () => {
    expect(compress(0.7)).toBe(0.9);
    expect(compress(0.3)).toBe(0.1);
    expect(compress(0.5)).toBe(0.5);
  });

  test("leaves a side alone that is off", () => {
    expect(compress(0.7, { highCompress: false })).toBe(0.7);
    expect(compress(0.3, { lowCompress: false })).toBe(0.3);
  });

  test("mixes with the signal by dry/wet", () => {
    expect(compress(0.7, { dryWet: 0 })).toBeCloseTo(0.7);
    expect(compress(0.7, { dryWet: 0.5 })).toBeCloseTo(0.8);
  });
});
