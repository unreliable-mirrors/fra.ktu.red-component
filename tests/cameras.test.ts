import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import puppeteer from "puppeteer-core";
import { bundlePage, findBrowser } from "./support/browser.ts";
import type { Page } from "./support/page.ts";
import { HEIGHT, WIDTH } from "./support/picture.ts";

let folder: string;
let server: ReturnType<typeof Bun.serve>;
let code: string;

beforeAll(async () => {
  code = await bundlePage();
  folder = mkdtempSync(join(tmpdir(), "red-cameras-"));
  // Only a page of a server has cameras.
  server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: () =>
      new Response("<!doctype html><body></body>", {
        headers: { "content-type": "text/html" },
      }),
  });
});

afterAll(async () => {
  await server?.stop(true);
  if (folder) rmSync(folder, { recursive: true, force: true });
});

/** A film of two grey pictures, for the browser to use as a camera that has this size only. */
const makeFilm = (width: number, height: number, frameRate: number): string => {
  const path = join(folder, `${width}x${height}.y4m`);
  const picture = Buffer.concat([
    Buffer.from("FRAME\n"),
    Buffer.alloc((width * height * 3) / 2, 128),
  ]);
  const start = `YUV4MPEG2 W${width} H${height} F${frameRate}:1 Ip A1:1 C420jpeg\n`;
  writeFileSync(path, Buffer.concat([Buffer.from(start), picture, picture]));
  return path;
};

/** What layers get from the camera that these arguments give the browser. It is never a real one. */
const readCameras = async (
  device: string,
  film?: string,
): Promise<Awaited<ReturnType<Page["readCameras"]>>> => {
  const browser = await puppeteer.launch({
    executablePath: findBrowser(),
    headless: true,
    args: [
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--use-fake-ui-for-media-stream",
      `--use-fake-device-for-media-stream${device}`,
      ...(film ? [`--use-file-for-fake-video-capture=${film}`] : []),
    ],
  });
  try {
    const page = await browser.newPage();
    await page.goto(server.url.href);
    await page.addScriptTag({ content: code });
    return await page.evaluate(
      async (width, height) => {
        const tests = (globalThis as any).tests as Page;
        await tests.start(width, height);
        return tests.readCameras();
      },
      WIDTH,
      HEIGHT,
    );
  } finally {
    await browser.close();
  }
};

// Each is seen by two layers at once: one that leaves the choice to the browser, and one that names the camera.
describe("a camera gives layers", () => {
  const gives = async (
    width: number,
    height: number,
    frameRate: number,
    camera: [device: string, film?: string],
  ) => {
    const picture = { width, height, frameRate };
    expect(await readCameras(...camera)).toEqual([picture, picture]);
  };

  test("1920 x 1080 if it has many sizes, at 30 pictures a second if it has more", () =>
    gives(1920, 1080, 30, ["=fps=60"]), 30_000);

  for (const [name, width, height] of [
    ["what it has if that is small", 640, 480],
    ["its whole picture if that is upright", 1080, 1920],
    ["its whole picture if that is 4:3", 1600, 1200],
  ] as const) {
    test(name, () =>
      gives(width, height, 30, ["", makeFilm(width, height, 30)]), 30_000);
  }
});
