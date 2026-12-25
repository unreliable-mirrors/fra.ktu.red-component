// Runs in the browser: one viewer, which is given one scene after the other.
import { Assets, Rectangle, Ticker, type Application } from "pixi.js";
import * as library from "../../dist/index.js";
import type { SceneRequest } from "./browser.ts";

const SCENE = "scene";
const store = library.DataStore.getInstance();

// Whatever the library picks at random is this: the seed of the noise, and any default that a scene doesn't fix.
Math.random = () => 0.4;

let now = 0;
let nextId = 1;

const emptyScene = (width: number, height: number) => ({
  name: SCENE,
  width,
  height,
  duration: 10,
  layers: [] as any[],
  shaders: [] as any[],
  modulators: [] as any[],
  signals: [],
  assets: {} as Record<string, string>,
  counter: 0,
});

const defaultsOf = (type: string) => {
  for (const exported of Object.values(library) as any[]) {
    const state = exported?.getDefaultState?.("defaults");
    if (state?.type === type) {
      return state;
    }
  }
  throw new Error(`No exported class has the default values of ${type}`);
};

const base64 = (pixels: ArrayLike<number>): string => {
  let text = "";
  for (let i = 0; i < pixels.length; i++) {
    text += String.fromCharCode(pixels[i]!);
  }
  return btoa(text);
};

const until = async (what: string, done: () => boolean) => {
  const start = performance.now();
  while (!done()) {
    if (performance.now() - start > 10000) {
      throw new Error(`Waited too long for ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
};

const application = (): Application => store.getStore("application");

const showFrame = () => Ticker.shared.update((now += 20));
const showFrames = () => [1, 2, 3].forEach(showFrame);

const layers = () => store.getStore(`instances.${SCENE}.layers`) as any[];
const hasPicture = (layer: any): boolean =>
  !layer._state.imageHash || layer.mainSprite?.texture?.width > 1;

/** The picture that arrives after all others, if the scene has one. */
let lastPicture: string | undefined;
/** While this is there, no picture that begins to load arrives before it is done. */
let held: Promise<void> | undefined;
const load = Assets.load.bind(Assets) as (address: string) => Promise<any>;
(Assets as any).load = async (address: string) => {
  const heldUntil = held;
  const loaded = await load(address);
  await heldUntil;
  if (address === lastPicture) {
    await until("the other pictures", () =>
      layers().every(
        (layer) => layer._state.imageHash === address || hasPicture(layer),
      ),
    );
  }
  return loaded;
};

const start = async (width: number, height: number) => {
  // An app has panels that follow the size too, and they are there before the viewer.
  library.EventDispatcher.getInstance().addEventListener(
    `${SCENE}.width`,
    "update",
    () => {},
  );
  store.setStore(SCENE, emptyScene(width, height));
  document.body.append(library.RedViewerComponent({ sceneState: SCENE }));
  await until(
    "the viewer",
    () => store.getStore(`instances.${SCENE}.playing`) === true,
  );
  // Time moves only when a scene is drawn, and it stays at the start of the scene.
  Ticker.shared.autoStart = false;
  Ticker.shared.stop();
  now = Ticker.shared.lastTime;
  store.setStore(`instances.${SCENE}.playing`, false);
  store.setStore(`instances.${SCENE}.elapsedTime`, 0);
};

const draw = async (request: SceneRequest) => {
  if (request.over) {
    const firstId = nextId;
    await draw(request.over);
    if (request.sameIds) nextId = firstId;
  }
  const { width, height } = application().canvas;
  const scene = emptyScene(width, height);
  const ids = request.layers.map(() => nextId++);
  const chooseLayers: (() => void)[] = [];
  const unchooseLayers: (() => void)[] = [];
  lastPicture = request.layers.find((layer) => layer.loadsLast)?.picture;
  const shaderState = ({ type, layer, ...fields }: any) => {
    const state = { ...defaultsOf(type), ...fields, id: nextId++ };
    const field = { mask_to: "baseLayerId", mask_from: "maskLayerId" }[
      type as string
    ];
    if (field) {
      chooseLayers.push(() => (state[field] = ids[layer]));
      unchooseLayers.push(() => {
        if (request.unchosen === "none") state[field] = null;
        else delete state[field];
      });
    }
    return state;
  };
  scene.layers = request.layers.map(({ picture, shaders, loadsLast, ...fields }, i) => {
    scene.assets[picture] = picture;
    return {
      ...defaultsOf("video"),
      ...fields,
      id: ids[i],
      imageHash: picture,
      shaders: [],
    };
  });
  const addShaders = () => {
    scene.layers.forEach((layer, i) => {
      layer.shaders = (request.layers[i]!.shaders ?? []).map(shaderState);
    });
    scene.shaders = (request.shaders ?? []).map(shaderState);
  };
  if (request.opened) {
    addShaders();
    chooseLayers.forEach((choose) => choose());
  }
  scene.modulators = (request.modulators ?? []).map((modulator) => ({
    ...defaultsOf(modulator.type),
    ...modulator,
    id: nextId++,
  }));
  const things = [...scene.layers, ...scene.shaders, ...scene.modulators];
  for (const thing of things.flatMap((thing) => [
    thing,
    ...(thing.shaders ?? []),
  ])) {
    for (const field of request.without ?? []) delete thing[field];
  }
  const asGiven = JSON.stringify(scene);
  let release = () => {};
  if (request.startsSlowly) {
    held = new Promise((resolve) => (release = resolve));
  }
  store.setStore(SCENE, scene);
  held = undefined;

  const pictures = () =>
    until("the pictures", () => {
      showFrame();
      return layers().every(hasPicture);
    });
  if (!request.startsSlowly) await pictures();
  showFrames();
  if (!request.opened) {
    const update = () => {
      store.touch(`${SCENE}.shaders`);
      store.touchIds(`${SCENE}.shaders`);
      store.touchIds(`${SCENE}.layers`);
      showFrames();
    };
    addShaders();
    update();
    chooseLayers.forEach((choose) => choose());
    update();
  }

  const allLayers = scene.layers;
  if (request.then) {
    const changed = scene.layers.filter((layer, i) => {
      const change = request.then![i] ?? {};
      if (change === "removed") return false;
      const { picture, ...fields } = change;
      Object.assign(layer, fields);
      if (picture) scene.assets[picture] = picture;
      if (picture !== undefined) layer.imageHash = picture;
      return true;
    });
    store.setStore(`${SCENE}.layers`, changed);
    store.touchIds(`${SCENE}.layers`);
    if (request.startsSlowly) {
      const startPictures = request.layers.map(({ picture }) => picture);
      await until("the pictures that were chosen later", () =>
        layers().every(
          (layer) =>
            startPictures.includes(layer._state.imageHash) || hasPicture(layer),
        ),
      );
      release();
      await new Promise((resolve) => setTimeout(resolve, 100));
      await pictures();
    }
    // A new picture takes a while. Anything else has to be right in the very next frame.
    if (request.then.some((change) => change !== "removed" && change.picture)) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      await pictures();
    }
  }

  if (request.broughtBack) {
    store.setStore(`${SCENE}.layers`, allLayers);
    store.touchIds(`${SCENE}.layers`);
    await pictures();
  }

  if (request.unchosen) {
    unchooseLayers.forEach((unchoose) => unchoose());
    store.touchIds(`${SCENE}.shaders`);
    store.touchIds(`${SCENE}.layers`);
  }

  // The viewer draws each frame over the last one, so this one starts from nothing.
  application().renderer.clear({ clear: true });
  showFrame();
  const screen = document.createElement("canvas");
  screen.width = width;
  screen.height = height;
  const context = screen.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(application().canvas, 0, 0);

  const { pixels } = application().renderer.extract.pixels({
    target: application().stage,
    frame: new Rectangle(0, 0, width, height),
    resolution: 1,
    clearColor: [0, 0, 0, 0],
  });
  return {
    width,
    height,
    kept: JSON.stringify(scene) === asGiven,
    stillLoaded: request.startsSlowly
      ? request.layers
          .map(({ picture }) => picture)
          .filter(
            (picture) =>
              Assets.cache.has(picture) &&
              !layers().some((layer) => layer._state.imageHash === picture),
          )
      : [],
    pixels: base64(pixels),
    screen: base64(context.getImageData(0, 0, width, height).data),
  };
};

/** Which cameras run after another one is chosen while the first one starts, and after a layer is removed so early. */
const chooseCameras = async () => {
  const streams: Record<string, MediaStream> = {};
  let release = () => {};
  const asked: string[] = [];
  Object.defineProperty(navigator, "mediaDevices", {
    value: {
      enumerateDevices: async () =>
        ["first", "second", "third"].map((deviceId) => ({
          kind: "videoinput",
          deviceId,
        })),
      getUserMedia: async ({ video }: any) => {
        const id = video.deviceId.exact;
        asked.push(id);
        await new Promise<void>((resolve) => (release = resolve));
        const canvas = document.createElement("canvas");
        canvas.getContext("2d")!.fillRect(0, 0, 10, 10);
        return (streams[id] = canvas.captureStream());
      },
    },
  });
  const isAsked = (id: string) =>
    until(`the ${id} camera`, () => asked.includes(id));
  const running = () =>
    Object.keys(streams).filter((id) => streams[id]!.active);

  const layer = { ...defaultsOf("camera"), id: nextId++, cameraId: "first" };
  const { width, height } = application().canvas;
  store.setStore(SCENE, { ...emptyScene(width, height), layers: [layer] });
  await isAsked("first");
  layer.cameraId = "second";
  store.touchIds(`${SCENE}.layers`);
  release();
  await isAsked("second");
  release();
  await until("the second camera to run", () => !!layers()[0].stream);
  const chosen = running();

  layer.cameraId = "third";
  store.touchIds(`${SCENE}.layers`);
  await isAsked("third");
  store.setStore(`${SCENE}.layers`, []);
  release();
  await new Promise((resolve) => setTimeout(resolve, 200));
  return { chosen, removed: running() };
};

/** The videos of the page that are loaded, that play, and that a layer shows, after each of these steps. */
const replaceVideos = async (clip: string, picture: string) => {
  const videos: HTMLVideoElement[] = [];
  const create = document.createElement;
  document.createElement = function (this: Document, ...args: any[]) {
    const element = (create as any).apply(this, args);
    if (args[0] === "video") videos.push(element);
    return element;
  } as any;
  // PixiJS has one of its own, without a source inside, to find out what the browser does with transparency.
  const isLoaded = (video?: HTMLVideoElement) =>
    !!video?.querySelector("source") && video.readyState > 0;
  const isPlaying = (video: HTMLVideoElement) => isLoaded(video) && !video.paused;
  const shown = () =>
    layers()
      .filter((layer) => layer._state.imageHash === clip)
      .map((layer) => layer.mainSprite?.texture?.source?.resource)
      .filter(isLoaded);

  const { width, height } = application().canvas;
  const layer = (imageHash: string) => ({
    ...defaultsOf("video"),
    id: nextId++,
    imageHash,
  });
  const [first, second] = [layer(clip), layer(clip)];
  // A mask reads the video of another layer.
  const masked = layer(picture);
  masked.shaders = [
    { ...defaultsOf("mask_from"), id: nextId++, maskLayerId: second.id },
  ];
  const both = [first, second, masked];
  const sceneOf = (layers: any[]) => ({
    ...emptyScene(width, height),
    assets: { [clip]: clip, [picture]: picture },
    layers,
  });

  const seen: Record<
    string,
    { loaded: number; playing: number; shown: number }
  > = {};
  const step = async (name: string, change: () => void) => {
    change();
    await until(name, () => {
      showFrame();
      return layers().every(
        (layer) => layer._state.imageHash !== clip || hasPicture(layer),
      );
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    showFrames();
    seen[name] = {
      loaded: videos.filter(isLoaded).length,
      playing: videos.filter(isPlaying).length,
      shown: new Set(shown()).size,
    };
  };
  const show = (imageHash: string) => {
    first.imageHash = imageHash;
    store.touchIds(`${SCENE}.layers`);
  };
  const keep = (layers: any[]) => store.setStore(`${SCENE}.layers`, layers);

  store.setStore(`instances.${SCENE}.playing`, true);
  await step("two layers", () => store.setStore(SCENE, sceneOf(both)));
  await step("one replaced", () => show(picture));
  await step("that undone", () => show(clip));
  await step("replaced and undone at once", () => {
    show(picture);
    show(clip);
  });
  await step("one removed", () => keep([first, masked]));
  await step("that undone too", () => keep(both));
  await step("removed and undone at once", () => {
    keep([first, masked]);
    keep(both);
  });
  await step("the same file opened again", () =>
    store.setStore(SCENE, sceneOf(structuredClone(both))),
  );
  await step("another file", () => store.setStore(SCENE, sceneOf([])));
  store.setStore(`instances.${SCENE}.playing`, false);
  document.createElement = create;
  return seen;
};

const page = { start, draw, chooseCameras, replaceVideos };
export type Page = typeof page;
(globalThis as any).tests = page;
