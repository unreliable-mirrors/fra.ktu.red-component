// Writes the reference pictures again: `bun run test:pictures`. Look at them before committing them.
import { readdir, rm } from "node:fs/promises";
import { resolve } from "node:path";
import "./dom.ts";
import { overSquares, toPng } from "./picture.ts";

const { drawScenes } = await import("./browser.ts");
const { REFERENCE_SCENES } = await import("./scenes.ts");

const folder = resolve(import.meta.dir, "../pictures");
const { drawings, errors } = await drawScenes(REFERENCE_SCENES);
if (errors.length > 0) {
  throw new Error(errors.join("\n"));
}
for (const file of await readdir(folder)) {
  await rm(resolve(folder, file));
}
for (const [name, { picture }] of Object.entries(drawings)) {
  await Bun.write(resolve(folder, `${name}.png`), toPng(overSquares(picture)));
}
console.log(`Wrote ${Object.keys(drawings).length} pictures to ${folder}`);
