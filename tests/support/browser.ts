import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";
import puppeteer from "puppeteer-core";
import type { Page } from "./page.ts";
import { HEIGHT, paintQuarters, WIDTH, type Picture } from "./picture.ts";

export type ShaderRequest = {
  type: string;
  /** For those that read another layer: which layer of the scene they use, counted from 0. */
  layer?: number;
  /** Any other field gets its default value. */
  [field: string]: unknown;
};

export type ModulatorRequest = {
  type: string;
  name: string;
  [field: string]: unknown;
};

export type LayerRequest = {
  /** As a `data:` address, or empty for none. */
  picture: string;
  shaders?: ShaderRequest[];
  /** Its picture arrives only when those of all other layers are there. */
  loadsLast?: boolean;
  [field: string]: unknown;
};

export type SceneRequest = {
  layers: LayerRequest[];
  /** Over the whole scene. */
  shaders?: ShaderRequest[];
  modulators?: ModulatorRequest[];
  /** What the noise begins with, from 0 to 1, instead of what it is for the other scenes. */
  seed?: number;
  /** The time in the scene, in seconds, instead of its start. */
  time?: number;
  /** This one was open before, and this scene takes its place. */
  over?: SceneRequest;
  /** Its things have the ids of those that were open before. */
  sameIds?: boolean;
  /** What one shader gives to the next is kept in 16-bit floats, as an app can ask for. */
  floats?: boolean;
  /** With its shaders from the start, as a file is opened. Otherwise they are added to what is already drawn. */
  opened?: boolean;
  /** Its things lack these fields, as in a file from before they were added. "video.angle" is one of a single type. */
  without?: string[];
  /** Then, once all of that is drawn, each layer gets these fields too, or is removed. */
  then?: (Partial<LayerRequest> | "removed")[];
  /** That happens at once, and the pictures of the start arrive only after it. */
  startsSlowly?: boolean;
  /** Then the removed layers come back, as when that is undone. */
  broughtBack?: boolean;
  /** Then time goes on. The last one is what is seen. */
  moments?: Moment[];
  /** At the end the shaders that read another layer lose it: by undoing the choice, or by choosing none. */
  unchosen?: "undone" | "none";
};

export type Moment = {
  /** In steps of 1/30 second. It can be between two. */
  time: number;
  /** What changes in each layer and in each shader on the scene. */
  layers?: Partial<LayerRequest>[];
  shaders?: object[];
  /** An export begins or ends, before this is drawn. */
  apart?: "begins" | "ends";
};

/** `picture` is the scene with its transparency, and `screen` what the viewer shows. */
export type Drawing = {
  picture: Picture;
  screen: Picture;
  /** Nothing in the scene was changed by drawing it. */
  kept: boolean;
  /** Of a scene that starts slowly: the pictures of the start that no layer has now, and that are still loaded. */
  stillLoaded: string[];
};

const BROWSERS = [
  process.env.TEST_BROWSER,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
];

export const findBrowser = (): string => {
  const found = BROWSERS.find((path) => path && existsSync(path));
  if (!found) {
    throw new Error(
      "No Chrome or Edge found. Name one in the environment variable TEST_BROWSER.",
    );
  }
  return found;
};

const asAddress = (type: string, file: string) =>
  `data:${type};base64,${readFileSync(resolve(import.meta.dir, file), "base64")}`;

/** Not with Bun's bundler: in 1.3.10 it puts PixiJS's modules in an order that doesn't run. */
export const bundlePage = async (): Promise<string> => {
  const built = await build({
    entryPoints: [resolve(import.meta.dir, "page.ts")],
    bundle: true,
    format: "iife",
    write: false,
  });
  return built.outputFiles[0]!.text;
};

/** Draws each scene in a real browser, all in the same page, and gives the errors that the browser wrote. */
export const drawScenes = async <Name extends string>(
  scenes: Record<Name, SceneRequest>,
  cameraPlaces: object[] = [],
): Promise<{
  drawings: Record<Name, Drawing>;
  /** What becomes of a layer with a camera, after each step. */
  cameras: Awaited<ReturnType<Page["chooseCameras"]>>;
  /** A camera that shows the quarters, on a layer with each of `cameraPlaces`. */
  placedCameras: Picture[];
  /** How many textures were made and not let go of again, after each step. */
  textures: Awaited<ReturnType<Page["countTextures"]>>;
  /** How many videos are loaded, play and are shown, after each step. */
  videos: Awaited<ReturnType<Page["replaceVideos"]>>;
  errors: string[];
}> => {
  const code = await bundlePage();
  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: true,
    // Drawn without the graphics card, so that every machine draws nearly the same.
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    defaultViewport: { width: 800, height: 600, deviceScaleFactor: 1 },
  });
  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    let drawing = "the start";
    const failed = (text: string) => errors.push(`${drawing}: ${text}`);
    page.on("pageerror", (error) => failed(String(error)));
    page.on("console", (message) => {
      if (message.type() === "error") failed(message.text());
    });
    await page.addScriptTag({ content: code });
    await page.evaluate(
      (width, height) =>
        ((globalThis as any).tests as Page).start(width, height),
      WIDTH,
      HEIGHT,
    );

    const drawings = {} as Record<Name, Drawing>;
    for (const name in scenes) {
      drawing = name;
      const { width, height, pixels, screen, ...rest } = await page.evaluate(
        (scene) => ((globalThis as any).tests as Page).draw(scene),
        scenes[name] as any,
      );
      const read = (text: string): Picture => ({
        width,
        height,
        pixels: Buffer.from(text, "base64"),
      });
      drawings[name] = {
        picture: read(pixels),
        screen: read(screen),
        ...rest,
      };
    }
    drawing = "textures";
    const textures = await page.evaluate(
      (picture) => ((globalThis as any).tests as Page).countTextures(picture),
      asAddress("image/png", "../pictures/original.png"),
    );
    drawing = "videos";
    const videos = await page.evaluate(
      (clip, picture) =>
        ((globalThis as any).tests as Page).replaceVideos(clip, picture),
      asAddress("video/webm", "clip.webm"),
      asAddress("image/png", "../pictures/original.png"),
    );
    drawing = "cameras";
    const cameras = await page.evaluate(() =>
      ((globalThis as any).tests as Page).chooseCameras(),
    );
    const placed = await page.evaluate(
      (picture, places) =>
        ((globalThis as any).tests as Page).placeCamera(picture, places),
      `data:image/png;base64,${paintQuarters().toString("base64")}`,
      cameraPlaces,
    );
    const placedCameras = placed.map((pixels) => ({
      width: WIDTH,
      height: HEIGHT,
      pixels: Buffer.from(pixels, "base64"),
    }));
    return { drawings, cameras, placedCameras, textures, videos, errors };
  } finally {
    await browser.close();
  }
};
