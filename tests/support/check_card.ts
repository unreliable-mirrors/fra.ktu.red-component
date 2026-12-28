// Draws with a graphics card what the tests draw without one, and writes a report to look at: `bun run check:card amd`.
import { mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";
import "./dom.ts";
import type { MovementCheck } from "./movements.ts";
import {
  differences,
  fromPng,
  overSquares,
  paintHowFar,
  toPng,
  type Picture,
} from "./picture.ts";

const { NO_CARD, openViewer } = await import("./browser.ts");
const { CARDS } = await import("./cards.ts");
const { LARGE_MOVEMENTS, MOVEMENTS } = await import("./movements.ts");
const { REFERENCE_SCENES } = await import("./scenes.ts");

/** Of 255. What is further off than the first differs as a test counts it, and than the second can be seen. */
const SLIGHTLY = 2;
const CLEARLY = 16;
/** One movement of a large scene without a card can take more than three minutes on a busy computer. */
const PATIENCE_MS = 20 * 60_000;

const began = performance.now();
const [choice = "", ...more] = process.argv.slice(2);
const card = CARDS[choice];
if (!card || more.some((argument) => !argument.startsWith("--"))) {
  console.error(
    `bun run check:card ${Object.keys(CARDS).join("|")} [--arguments --for --the --browser]`,
  );
  process.exit(2);
}
const options = { ...card.options, args: [...(card.options.args ?? []), ...more] };

type Viewer = Awaited<ReturnType<typeof openViewer>>;

const errors: string[] = [];
let cardName = "";
/** Every browser is asked, as each could take another card. */
const withCard = async <T>(
  use: (viewer: Viewer) => Promise<T>,
  width?: number,
  height?: number,
): Promise<T> => {
  const viewer = await openViewer(options, width, height);
  try {
    cardName = await viewer.cardName();
    if (!card.isWanted(cardName)) {
      console.error(
        `This isn't the wanted card (${choice}): the browser draws with "${cardName}". Nothing was compared.`,
      );
      await viewer.close();
      process.exit(1);
    }
    return await use(viewer);
  } finally {
    errors.push(...viewer.errors);
    await viewer.close();
  }
};

const withoutCard = async <T>(
  use: (viewer: Viewer) => Promise<T>,
  width?: number,
  height?: number,
): Promise<T> => {
  const viewer = await openViewer(
    { ...NO_CARD, protocolTimeout: PATIENCE_MS },
    width,
    height,
  );
  try {
    return await use(viewer);
  } finally {
    await viewer.close();
  }
};

type Case = {
  name: string;
  /** Of 255. */
  largest: number;
  /** In percent of the pixels. */
  clearly: number;
  slightly: number;
  /** The furthest that a pixel is off at the end, where nothing should be left. */
  left?: number;
  milliseconds?: number;
};

const folder = resolve(import.meta.dir, "../cards", choice);
const cases: Case[] = [];

const compare = async (
  name: string,
  stored: Picture,
  drawn: Picture,
  rest: Partial<Case> = {},
) => {
  const off = differences(stored, drawn);
  const share = (threshold: number) =>
    (100 * off.filter((difference) => difference > threshold).length) /
    off.length;
  cases.push({
    name,
    largest: off.reduce((a, b) => Math.max(a, b), 0),
    clearly: share(CLEARLY),
    slightly: share(SLIGHTLY),
    ...rest,
  });
  const pictures = {
    stored,
    card: drawn,
    difference: paintHowFar(stored, drawn, SLIGHTLY, CLEARLY),
  };
  for (const [kind, picture] of Object.entries(pictures)) {
    await Bun.write(resolve(folder, `${name}.${kind}.png`), toPng(picture));
  }
};

const furthestFrom = (picture: Picture, colour: number[]): number =>
  picture.pixels.reduce(
    (most, value, i) => Math.max(most, Math.abs(value - colour[i % 4]!)),
    0,
  );

const playAll = async (
  viewer: Viewer,
  movements: Record<string, MovementCheck>,
  timed: boolean,
) => {
  const played: Record<string, Awaited<ReturnType<Viewer["play"]>>> = {};
  for (const [name, { endsAs, ...movement }] of Object.entries(movements)) {
    played[name] = await viewer.play(name, {
      ...movement,
      timed: timed ? movement.timed : [],
    });
  }
  return played;
};

const compareMovements = async (
  movements: Record<string, MovementCheck>,
  onCard: Awaited<ReturnType<typeof playAll>>,
  onNone: Awaited<ReturnType<typeof playAll>>,
) => {
  for (const [name, { endsAs, timed }] of Object.entries(movements)) {
    const { picture, milliseconds } = onCard[name]!;
    await compare(name, overSquares(onNone[name]!.picture), overSquares(picture), {
      left: endsAs && furthestFrom(picture, endsAs),
      milliseconds: timed && milliseconds,
    });
  }
};

// All with the card first, so that a wrong one is known at once.
const [drawings, small] = await withCard(async (viewer) => {
  console.log(`Drawing with ${cardName}`);
  const drawings: Record<string, Picture> = {};
  for (const [name, scene] of Object.entries(REFERENCE_SCENES)) {
    drawings[name] = (await viewer.draw(name, scene)).picture;
  }
  return [drawings, await playAll(viewer, MOVEMENTS, true)] as const;
});
const largeOnes = await withCard(
  (viewer) => playAll(viewer, LARGE_MOVEMENTS, true),
  1920,
  1080,
);
const smallWithout = await withoutCard((viewer) => playAll(viewer, MOVEMENTS, false));
const largeWithout = await withoutCard(
  (viewer) => playAll(viewer, LARGE_MOVEMENTS, false),
  1920,
  1080,
);

await rm(folder, { recursive: true, force: true });
await mkdir(folder, { recursive: true });
for (const [name, picture] of Object.entries(drawings)) {
  const file = resolve(import.meta.dir, "../pictures", `${name}.png`);
  const stored = fromPng(await Bun.file(file).bytes());
  await compare(name, stored, overSquares(picture));
}
await compareMovements(MOVEMENTS, small, smallWithout);
await compareMovements(LARGE_MOVEMENTS, largeOnes, largeWithout);

cases.sort(
  (a, b) =>
    b.clearly - a.clearly || b.slightly - a.slightly || b.largest - a.largest,
);
const percent = (share: number) =>
  share === 0 ? "0 %" : share < 0.01 ? "< 0.01 %" : `${share.toFixed(2)} %`;
const inWords = ({ largest, clearly, slightly, left, milliseconds }: Case) =>
  [
    `largest difference ${largest} of 255`,
    `${percent(clearly)} of the pixels differ clearly (more than ${CLEARLY}), ${percent(slightly)} at all (more than ${SLIGHTLY})`,
    ...(left === undefined ? [] : [`ghosts: ${left} levels`]),
    ...(milliseconds === undefined
      ? []
      : [
          `${milliseconds.toFixed(1)} ms per frame, ${Math.round(1000 / milliseconds)} frames per second`,
        ]),
  ].join("; ");

const when = `${new Date().toISOString().slice(0, 10)}, ${process.platform}, in ${Math.round((performance.now() - began) / 1000)} seconds`;

const escape = (text: string) =>
  text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const pictureOf = (name: string, kind: string) =>
  `<img loading="lazy" src="${encodeURIComponent(`${name}.${kind}.png`)}">`;
await Bun.write(
  resolve(folder, "index.html"),
  `<!DOCTYPE html>
<meta charset="utf-8">
<title>${escape(cardName)}</title>
<style>
  body { background: #222; color: #ddd; font: 15px sans-serif; margin: 24px; }
  div { display: grid; grid-template-columns: repeat(3, minmax(0, 600px)); gap: 8px; }
  img { width: 100%; image-rendering: pixelated; }
</style>
<h1>${escape(cardName)}</h1>
<p>${escape(when)}</p>
<p>Without a card, with it, and the difference: orange is more than ${SLIGHTLY} of 255, red more than ${CLEARLY}. The worst first.</p>
${cases
  .map(
    (one) => `<h2>${escape(one.name)}</h2>
<p>${escape(inWords(one))}</p>
<div>${["stored", "card", "difference"].map((kind) => pictureOf(one.name, kind)).join("")}</div>`,
  )
  .join("\n")}
`,
);
await Bun.write(
  resolve(folder, "results.json"),
  JSON.stringify({ card: cardName, errors, cases }, null, 2),
);

for (const one of cases) {
  if (one.slightly > 0 || one.left !== undefined || one.milliseconds) {
    console.log(`${one.name}: ${inWords(one)}`);
  }
}
const same = cases.filter(({ slightly }) => slightly === 0).length;
console.log(`${same} of ${cases.length} don't differ.`);
console.log(`Look at ${resolve(folder, "index.html")}`);
if (errors.length > 0) {
  console.error(`The browser wrote errors:\n${errors.join("\n")}`);
  process.exitCode = 1;
}
