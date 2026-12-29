// Runs in the browser: one viewer, which is given one scene after the other.
import {
  Application,
  Assets,
  Rectangle,
  Sprite,
  TexturePool,
  Ticker,
  UPDATE_PRIORITY,
} from "pixi.js";
import * as library from "../../dist/index.js";
import type { Moment, Movement, SceneRequest } from "./browser.ts";
import { Trails } from "./trails.ts";

const SCENE = "scene";
const store = library.DataStore.getInstance();

// Whatever the library picks at random is this: the seed of the noise, and any default that a scene doesn't fix.
const SEED = 0.4;
let seed = SEED;
Math.random = () => seed;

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

const setTime = (steps: number) =>
  store.setStore(`instances.${SCENE}.elapsedTime`, (steps * 1000) / 30);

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

const showMoment = (
  scene: ReturnType<typeof emptyScene>,
  { time, layers = [], shaders = [], onLayers = [], undrawn }: Moment,
) => {
  setTime(time);
  layers.forEach((fields, i) => Object.assign(scene.layers[i], fields));
  shaders.forEach((fields, i) => Object.assign(scene.shaders[i], fields));
  onLayers.forEach((shaders, i) =>
    shaders.forEach((fields, j) => Object.assign(scene.layers[i].shaders[j], fields)),
  );
  store.touchIds(`${SCENE}.layers`);
  store.touchIds(`${SCENE}.shaders`);
  if (!undrawn) showFrame();
};

/** How often the graphics card is told to draw something for one frame. */
const countDrawCalls = (): number => {
  const { gl } = application().renderer as any;
  const names = ["drawElements", "drawArrays", "drawElementsInstanced", "drawArraysInstanced"];
  let count = 0;
  for (const name of names) {
    const original = gl[name];
    gl[name] = (...args: any[]) => (count++, original.apply(gl, args));
  }
  showFrame();
  for (const name of names) delete gl[name];
  return count;
};

/** The scene with its transparency. */
const readScene = (): string => {
  const { width, height } = application().canvas;
  const { pixels } = application().renderer.extract.pixels({
    target: application().stage,
    frame: new Rectangle(0, 0, width, height),
    resolution: 1,
    clearColor: [0, 0, 0, 0],
  });
  return base64(pixels);
};

/** Whatever asks the graphics card is told that. PixiJS asked it already. */
const limitTextures = (longestSide?: number) => {
  const { gl } = application().renderer as any;
  delete gl.getParameter;
  const getParameter = gl.getParameter.bind(gl);
  if (longestSide) {
    gl.getParameter = (name: number) => (name === gl.MAX_TEXTURE_SIZE ? longestSide : getParameter(name));
  }
};

/** What `draw` drew last. */
let drawn = emptyScene(1, 1);

const draw = async (request: SceneRequest) => {
  if (request.over) {
    const firstId = nextId;
    await draw(request.over);
    if (request.sameIds) nextId = firstId;
  }
  seed = request.seed ?? SEED;
  limitTextures(request.longestSide);
  TexturePool.textureOptions.format = request.floats ? "rgba16float" : undefined;
  store.setStore(`instances.${SCENE}.elapsedTime`, (request.time ?? 0) * 1000);
  const { width, height } = application().canvas;
  const scene = emptyScene(width, height);
  const ids = request.layers.map(() => nextId++);
  const chooseLayers: (() => void)[] = [];
  const unchooseLayers: (() => void)[] = [];
  lastPicture = request.layers.find((layer) => layer.loadsLast)?.picture;
  const shaderState = ({ type, layer, ...fields }: any) => {
    const state = { ...defaultsOf(type), ...fields, id: nextId++ };
    const field = {
      mask_to: "baseLayerId",
      mask_from: "maskLayerId",
      rgblend: "blendLayerId",
      datamosh: "movementLayerId",
    }[type as string];
    if (field && layer !== undefined) {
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
    for (const field of request.without ?? []) {
      const [name, type] = field.split(".").reverse();
      if (!type || type === thing.type) delete thing[name!];
    }
  }
  drawn = scene;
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

  let endApart = () => {};
  for (const moment of request.moments ?? []) {
    if (moment.apart === "begins") endApart = library.keepPicturesApart(SCENE);
    if (moment.apart === "ends") endApart();
    showMoment(scene, moment);
  }

  // The viewer draws each frame over the last one, so this one starts from nothing.
  application().renderer.clear({ clear: true });
  const drawCalls = countDrawCalls();
  const screen = document.createElement("canvas");
  screen.width = width;
  screen.height = height;
  const context = screen.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(application().canvas, 0, 0);

  const pixels = readScene();
  endApart();
  limitTextures();
  return {
    width,
    height,
    drawCalls,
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
    pixels,
    screen: base64(context.getImageData(0, 0, width, height).data),
  };
};

/** The card may work on for a while after it was told everything. It has to be done before a pixel can be read. */
const waitForCard = () => {
  const { gl } = application().renderer as any;
  const bound = gl.getParameter(gl.FRAMEBUFFER_BINDING);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.bindFramebuffer(gl.FRAMEBUFFER, bound);
};

const play = async ({ scene, moments, trailFade, timed = [] }: Movement) => {
  await draw(scene);
  const app = application();
  const { width, height } = app.canvas;
  const trails =
    trailFade === undefined ? undefined : new Trails(app, trailFade);
  // As in the editor, the trails are shown and not the scene itself.
  if (trails) Ticker.shared.remove(app.render, app);
  const show = (moment: Moment) => {
    showMoment(drawn, moment);
    trails?.addDrawing();
  };
  moments.forEach(show);
  const pixels = trails ? base64(trails.read()) : readScene();

  waitForCard();
  const start = performance.now();
  for (const moment of timed) {
    show(moment);
    waitForCard();
  }
  const milliseconds = (performance.now() - start) / timed.length;
  if (trails) {
    trails.destroy();
    Ticker.shared.add(app.render, app, UPDATE_PRIORITY.LOW);
  }
  return { width, height, pixels, milliseconds };
};

const cardName = (): string => {
  const { gl } = application().renderer as any;
  const names = gl.getExtension("WEBGL_debug_renderer_info");
  return gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
};

/** The textures that are made from now on and not let go of again. PixiJS lets go of older ones whenever it likes. */
const watchTextures = () => {
  const { gl } = application().renderer as any;
  const { createTexture, deleteTexture } = gl;
  const made = new Set<WebGLTexture>();
  gl.createTexture = () => {
    const texture = createTexture.call(gl);
    made.add(texture);
    return texture;
  };
  gl.deleteTexture = (texture: WebGLTexture) => {
    made.delete(texture);
    deleteTexture.call(gl, texture);
  };
  return {
    made,
    end: () => {
      delete gl.createTexture;
      delete gl.deleteTexture;
    },
  };
};

/** Of a scene with shaders that keep earlier pictures, after each step. */
const countTextures = async (picture: string) => {
  const watch = watchTextures();

  const { width, height } = application().canvas;
  const onionSkin = () => ({
    ...defaultsOf("onion_skin"),
    id: nextId++,
    copies: 2,
    spacing: 1,
  });
  const scene = {
    ...emptyScene(width, height),
    assets: { [picture]: picture },
    layers: [{ ...defaultsOf("video"), id: nextId++, imageHash: picture }],
  };
  // PixiJS keeps a few textures for all shaders, and those are there after this.
  scene.layers[0].shaders = [onionSkin(), onionSkin()];
  const update = () => {
    store.touch(`${SCENE}.shaders`);
    store.touchIds(`${SCENE}.shaders`);
    store.touchIds(`${SCENE}.layers`);
  };
  let time = 0;
  const play = () => {
    for (let i = 0; i < 6; i++) {
      setTime(++time);
      showFrame();
    }
  };
  store.setStore(SCENE, scene);
  await until("the picture", () => {
    showFrame();
    return layers().every(hasPicture);
  });
  play();
  scene.layers[0].shaders = [];
  update();
  play();
  watch.made.clear();

  const seen: Record<string, number> = {};
  const step = (name: string, change: () => void) => {
    change();
    update();
    play();
    seen[name] = watch.made.size;
  };
  const [first, second] = [onionSkin(), onionSkin()];
  step("one", () => (scene.layers[0].shaders = [first]));
  step("two on the same layer", () => (scene.layers[0].shaders = [first, second]));
  step("one of them hidden", () => (second.visible = false));
  step("shown again", () => (second.visible = true));
  step("one of them with fewer copies", () => (second.copies = 1));
  step("the layer hidden", () => (scene.layers[0].visible = false));
  step("the layer shown again", () => (scene.layers[0].visible = true));
  let end = () => {};
  step("during an export", () => (end = library.keepPicturesApart(SCENE)));
  step("after the export", () => end());
  step("time jumps back, and a moment later", () => (time = 0));
  step("one of them removed", () => (scene.layers[0].shaders = [first]));
  const movement = { ...defaultsOf("movement_extraction"), id: nextId++, delay: 4 };
  step("one that compares with step 4", () => (scene.layers[0].shaders = [movement]));
  step("with a shorter delay", () => (movement.delay = 1));
  const mosh = { ...defaultsOf("datamosh"), id: nextId++ };
  step("one that drags", () => (scene.layers[0].shaders = [mosh]));
  step("with larger blocks", () => (mosh.blockSize = 50));
  step("during an export of that", () => (end = library.keepPicturesApart(SCENE)));
  step("after that export", () => end());
  step("that one hidden", () => (mosh.visible = false));
  step("that one shown again", () => (mosh.visible = true));
  const feedback = { ...defaultsOf("feedback"), id: nextId++ };
  step("one that zooms its last result", () => (scene.layers[0].shaders = [feedback]));
  step("steps left out", () => (time += 3));
  step("that zoom hidden", () => (feedback.visible = false));
  step("that zoom shown again", () => (feedback.visible = true));
  const slice = { ...defaultsOf("time_slice"), id: nextId++ };
  step("one that slices time", () => (scene.layers[0].shaders = [slice]));
  step("a second later", () => {
    for (let i = 0; i < 40; i++) {
      setTime(++time);
      showFrame();
    }
  });
  step("with a shorter length", () => (slice.length = 3));
  step("during an export of the slices", () => (end = library.keepPicturesApart(SCENE)));
  step("after the export of the slices", () => end());
  step("time jumps back for the slices", () => (time = 0));
  step("the slices hidden", () => (slice.visible = false));
  step("the slices shown again", () => (slice.visible = true));
  store.setStore(`${SCENE}.layers`, []);
  showFrame();
  seen["the layer removed"] = watch.made.size;
  watch.end();
  setTime(0);
  return seen;
};

/** How many textures a Rainbow Halo has beyond those that all shaders share, after each step. */
const changeHalo = async (picture: string) => {
  const { width, height } = application().canvas;
  const halo = { ...defaultsOf("rainbow_halo"), id: nextId++ };
  const scene = {
    ...emptyScene(width, height),
    assets: { [picture]: picture },
    layers: [
      { ...defaultsOf("video"), id: nextId++, imageHash: picture, shaders: [halo] },
    ],
  };
  store.setStore(SCENE, scene);
  await until("the picture", () => {
    showFrame();
    return layers().every(hasPicture);
  });
  showFrames();
  const seen: Record<string, number> = {};
  const watch = watchTextures();
  const step = (name: string, fields: object[]) => {
    for (const some of fields) {
      Object.assign(halo, some);
      store.touchIds(`${SCENE}.layers`);
      store.touchIds(`${SCENE}.layers.!${scene.layers[0]!.id}.shaders`);
      showFrame();
    }
    seen[name] = watch.made.size;
  };
  const moving = [...Array(20).keys()];
  step("as it grows", moving.map((i) => ({ radius: 30 + 5 * i, arms: 10 + i })));
  step("with a twist", [{ twist: 90 }]);
  step("as that grows", moving.map((i) => ({ radius: 200 - 8 * i, twist: 9 * i })));
  store.setStore(`${SCENE}.layers`, []);
  showFrame();
  seen.removed = watch.made.size;
  watch.end();
  return seen;
};

/** How many textures a scene with backgrounds makes beyond the one that they share, and the colour at the corner of the scene, after each step. */
const changeBackgrounds = async () => {
  const { width, height } = application().canvas;
  const background = (color: string) => ({
    ...defaultsOf("background"),
    id: nextId++,
    color,
  });
  const [first, second] = [background("#c04080"), background("#40c080")];
  const ramp = { ...defaultsOf("lfo"), id: nextId++, name: "ramp", hz: 1 };
  const scene = { ...emptyScene(width, height), modulators: [ramp] };
  store.setStore(SCENE, scene);
  showFrames();

  const seen: Record<string, { textures: number; colour: number[] }> = {};
  const watch = watchTextures();
  const step = async (name: string, change: () => unknown, frames = 3) => {
    await change();
    store.touchIds(`${SCENE}.layers`);
    for (let i = 0; i < frames; i++) {
      setTime(i);
      showFrame();
    }
    const { canvas } = application();
    const { pixels } = application().renderer.extract.pixels({
      target: application().stage,
      frame: new Rectangle(canvas.width - 1, canvas.height - 1, 1, 1),
      resolution: 1,
      clearColor: [0, 0, 0, 0],
    });
    seen[name] = { textures: watch.made.size, colour: [...pixels] };
  };
  const show = (...layers: any[]) => store.setStore(`${SCENE}.layers`, layers);

  // The one that they share, and what PixiJS keeps for all, are there after this.
  await step("warm", () => show(first));
  delete seen.warm;
  watch.made.clear();
  await step("one", () => show(first));
  await step("another colour", () => (first.color = "#4080c0"));
  await step(
    "a signal changes the colour",
    () => (first.signaledFields = { color: "modulator.ramp" }),
    100,
  );
  await step("without the signal", () => (first.signaledFields = {}));
  await step("a second one over it", () => show(first, second));
  await step("that removed", () => show(first));
  await step("hidden and shown again", () => {
    first.visible = false;
    store.touchIds(`${SCENE}.layers`);
    showFrames();
    first.visible = true;
  });
  await step("another viewer closed, with all its textures", async () => {
    const other = new Application();
    await other.init({ width: 10, height: 10, autoStart: false });
    other.stage.addChild(new Sprite(layers()[0].mainSprite.texture));
    other.render();
    other.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
  });
  await step("a larger scene", () =>
    application().renderer.resize(width + 50, height + 50),
  );
  await step("the scene as it was", () => application().renderer.resize(width, height));
  await step("all removed", () => show());
  // A see-through one has a pixel of its own.
  const [third, fourth] = [background("#c0408080"), background("#40c08080")];
  await step("a see-through one", () => show(third));
  await step("another see-through colour", () => (third.color = "#4080c040"));
  await step("a second see-through one", () => show(third, fourth));
  await step("the first see-through one removed", () => show(fourth));
  await step("all see-through ones removed", () => show());
  watch.end();
  setTime(0);
  return seen;
};

/** What becomes of a layer whose camera is chosen, changed, missing or refused. */
const chooseCameras = async () => {
  let connected = ["first", "second", "third"];
  let refused = false;
  /** While this is there, a camera starts only once it is done. */
  let held: Promise<void> | undefined;
  let release = () => {};
  const hold = () => {
    held = new Promise((resolve) => (release = resolve));
  };
  let streams: { id: string; stream: MediaStream }[] = [];
  let asked: string[] = [];
  const devices = Object.assign(new EventTarget(), {
    enumerateDevices: async () =>
      connected.map((deviceId) => ({ kind: "videoinput", deviceId })),
    getUserMedia: async ({ video }: any) => {
      asked.push(video.deviceId?.exact ?? "any");
      await held;
      if (refused) throw new DOMException("Refused", "NotAllowedError");
      const id = video.deviceId?.exact ?? connected[0];
      if (!connected.includes(id)) {
        throw new DOMException("Not there", "OverconstrainedError");
      }
      const canvas = document.createElement("canvas");
      canvas.getContext("2d")!.fillRect(0, 0, 10, 10);
      const stream = canvas.captureStream();
      stream.getVideoTracks()[0]!.getSettings = () => ({ deviceId: id });
      streams.push({ id, stream });
      return stream;
    },
  });
  Object.defineProperty(navigator, "mediaDevices", { value: devices });
  const connect = (...ids: string[]) => {
    connected = ids;
    devices.dispatchEvent(new Event("devicechange"));
  };
  const errors: string[] = [];
  const logError = console.error;
  console.error = (...args) => errors.push(args.map(String).join(" "));

  const settle = async () => {
    for (let i = 0; i < 10; i++) {
      store.touchIds(`${SCENE}.layers`);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };
  /** Since the last time, over several repaints. */
  const look = async () => {
    await settle();
    const seen = {
      asked,
      running: streams.filter(({ stream }) => stream.active).map(({ id }) => id),
      saved: layers()[0]?._state.cameraId,
      errors: errors.splice(0),
    };
    asked = [];
    return seen;
  };
  const { width, height } = application().canvas;
  const open = (cameraId?: string) => {
    const layer = { ...defaultsOf("camera"), id: nextId++, cameraId };
    store.setStore(SCENE, { ...emptyScene(width, height), layers: [layer] });
    return layer;
  };
  const choose = (layer: any, cameraId: string) => {
    layer.cameraId = cameraId;
    store.touchIds(`${SCENE}.layers`);
  };

  const seen: Record<string, Awaited<ReturnType<typeof look>>> = {};
  hold();
  let layer = open("first");
  choose(layer, "second");
  release();
  seen["another one while the first starts"] = await look();

  hold();
  choose(layer, "third");
  store.setStore(`${SCENE}.layers`, []);
  release();
  seen["a layer that is removed while it starts"] = await look();

  held = undefined;
  layer = open("");
  seen["no choice"] = await look();
  choose(layer, "first");
  seen["the one that runs already"] = await look();
  choose(layer, "second");
  seen["another one"] = await look();
  choose(layer, "");
  seen["no choice again"] = await look();
  open("default");
  seen["the word default"] = await look();

  open("fourth");
  seen["one that isn't connected"] = await look();
  connect("first", "second");
  seen["another one is unplugged"] = await look();
  connect("first", "fourth");
  seen["it is connected later"] = await look();

  refused = true;
  layer = open("first");
  seen["access is refused"] = await look();
  connect("first", "second");
  seen["access is refused, and another is connected"] = await look();
  choose(layer, "second");
  seen["access is refused to another one"] = await look();

  store.setStore(`${SCENE}.layers`, []);
  console.error = logError;
  return seen;
};

/** The pictures that layers get from a camera of the browser: one that leaves the choice to it, and one that names the camera. */
const readCameras = async () => {
  const { width, height } = application().canvas;
  const layer = { ...defaultsOf("camera"), id: nextId++, cameraId: "" };
  store.setStore(SCENE, { ...emptyScene(width, height), layers: [layer] });
  const videoOf = (i: number): HTMLVideoElement | undefined => {
    const video = layers()[i]?.mainSprite.texture.source.resource;
    return video?.videoWidth > 0 ? video : undefined;
  };
  const settingsOf = (i: number) =>
    (videoOf(i)!.srcObject as MediaStream).getVideoTracks()[0]!.getSettings();
  await until("the first layer", () => !!videoOf(0));
  const { deviceId } = settingsOf(0);
  store.setStore(`${SCENE}.layers`, [
    layer,
    { ...defaultsOf("camera"), id: nextId++, cameraId: deviceId },
  ]);
  await until("the second layer", () => !!videoOf(1));
  const seen = [0, 1].map((i) => ({
    width: videoOf(i)!.videoWidth,
    height: videoOf(i)!.videoHeight,
    frameRate: settingsOf(i).frameRate,
  }));
  store.setStore(`${SCENE}.layers`, []);
  return seen;
};

/** The scene with a camera that shows this picture, on a layer with each of these fields. */
const placeCamera = async (picture: string, places: object[]) => {
  const image = new Image();
  image.src = picture;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d")!;
  navigator.mediaDevices.getUserMedia = async () => canvas.captureStream();

  const { width, height } = application().canvas;
  const seen: string[] = [];
  for (const place of places) {
    const layer = { ...defaultsOf("camera"), ...place, id: nextId++ };
    store.setStore(SCENE, { ...emptyScene(width, height), layers: [layer] });
    await until("the camera", () => {
      // A stream gets a picture only when something is drawn.
      context.drawImage(image, 0, 0);
      return layers()[0]?.mainSprite.texture.width > 1;
    });
    showFrames();
    seen.push(readScene());
  }
  store.setStore(`${SCENE}.layers`, []);
  return seen;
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

const page = {
  start,
  draw,
  play,
  cardName,
  countTextures,
  changeBackgrounds,
  changeHalo,
  chooseCameras,
  placeCamera,
  readCameras,
  replaceVideos,
};
export type Page = typeof page;
(globalThis as any).tests = page;
