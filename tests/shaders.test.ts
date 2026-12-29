import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { AVAILABLE_SHADERS, CATEGORIZED_SHADERS } from "../dist/index.js";
import { drawScenes } from "./support/browser.ts";
import {
  belowSlope,
  differences,
  fromPng,
  overSquares,
  QUARTERS,
  paintDifference,
  SLOPES,
  toPng,
  WIDTH,
  type Picture,
} from "./support/picture.ts";
import {
  ANCHORS,
  AROUND_SHAPES,
  BEYOND,
  BLENDED,
  BLENDS,
  BLUR_RADII,
  CHECK_SCENES,
  DIVIDED_BY,
  DRIP_ANGLES,
  FADINGS,
  FLAT_LAYERS,
  GRIDS,
  HEALINGS,
  HALO_ARMS,
  HIDDEN,
  KALEIDOSCOPES,
  KEEP_ONE_COLOUR,
  PALETTES,
  LINES,
  LONG_FEEDBACKS,
  LUMA_KEYS,
  NOTHING_TO_SMOOTH,
  NO_DRAGS,
  NO_FEEDBACKS,
  NO_MOVEMENTS,
  NO_SLICES,
  ODD_ENGRAVINGS,
  ODD_FEEDBACKS,
  ODD_SLICES,
  OTHER_VALUES,
  PLACED_SHADERS,
  READ_ANOTHER_LAYER,
  RECOLOURS,
  REFERENCE_SCENES,
  RINGS,
  SAME_DRAGS,
  SAME_FEEDBACKS,
  SAME_MOVEMENTS,
  SAME_ONIONS,
  SAME_SLICES,
  SEEDS,
  SHADOW_PLACES,
  SPLIT,
  SPLITS,
  STROBE_MODES,
  STROBE_TIMES,
  STROKES,
  strobeName,
  VHS_PARTS,
  XEROX_TURNS,
} from "./support/scenes.ts";

const PICTURES = resolve(import.meta.dir, "pictures");
const FAILURES = resolve(import.meta.dir, "failures");

// Windows and Linux draw exactly the same without a graphics card, so this is only for another version of the browser
// rounding differently: a shade more or less, and a few pixels that land on the other side of a threshold.
/** A pixel differs when its red, green or blue is further off than this, of 255. */
const COLOUR_TOLERANCE = 2;
/** A picture differs when more of its pixels do than this, of 60,000. */
const PIXEL_TOLERANCE = 30;
/** Rounding, for what is compared with something drawn by the same browser. */
const ROUNDING = 2;
/** The screen is drawn upside down compared to an export, so what depends on exact coordinates can round differently. */
const SCREEN_TOLERANCE = 130;

const {
  drawings,
  cameras,
  placedCameras,
  textures,
  haloTextures,
  backgrounds,
  faded,
  videos,
  errors,
} = await drawScenes(
  { ...REFERENCE_SCENES, ...CHECK_SCENES },
  Object.values(ANCHORS).map(([{ picture, ...fields }]) => fields),
);
const draw = (name: string): Picture => drawings[name]!.picture;
const original = draw("original");

const differing = (a: Picture, b: Picture, tolerance: number): number =>
  differences(a, b).filter((difference) => difference > tolerance).length;

const alphaAt = (picture: Picture, x: number, y: number): number =>
  picture.pixels[(y * picture.width + x) * 4 + 3]!;

rmSync(FAILURES, { recursive: true, force: true });

test("the browser wrote no errors", () => {
  expect(errors).toEqual([]);
});

test("every shader is in one category", () => {
  expect(Object.values(CATEGORIZED_SHADERS).flat().sort()).toEqual(
    [...AVAILABLE_SHADERS].sort(),
  );
});

describe("reference pictures", () => {
  test("none is left over", () => {
    expect(readdirSync(PICTURES).sort()).toEqual(
      Object.keys(REFERENCE_SCENES)
        .map((name) => `${name}.png`)
        .sort(),
    );
  });

  for (const name in REFERENCE_SCENES) {
    test(name, async () => {
      const file = resolve(PICTURES, `${name}.png`);
      if (!existsSync(file)) {
        throw new Error(
          `${name} has no reference picture. Write it with \`bun run test:pictures\`, and look at it.`,
        );
      }
      const expected = fromPng(readFileSync(file));
      const actual = overSquares(draw(name));
      const count = differing(expected, actual, COLOUR_TOLERANCE);
      if (count > PIXEL_TOLERANCE) {
        await Bun.write(resolve(FAILURES, `${name}.png`), toPng(actual));
        await Bun.write(
          resolve(FAILURES, `${name}.difference.png`),
          toPng(paintDifference(expected, actual, COLOUR_TOLERANCE)),
        );
        throw new Error(
          `${name} differs from its reference picture in ${count} pixels. See tests/failures/${name}.png and ${name}.difference.png.`,
        );
      }
    });
  }
});

/** What these do with their default values is nothing. */
const CHANGES_NOTHING = ["adjustment", "datamosh", "feedback", "onion_skin", "time_slice"];

/** How far these move or spread colours, in pixels, so what is transparent can get some of them. */
const REACH: Record<string, number> = {
  anaglyph: 10,
  antialias: 1,
  blur: 8,
  crosses: 10,
  drop_shadow: 18,
  edges: 3,
  hnoise: 20,
  hsb_blur: 8,
  outer_glow: 21,
  outer_stroke: 3,
  pixelate: 10,
  scramble: 5,
};

/** The pixels that are transparent, and so is everything around them as far as `reach`. */
const transparentPixels = (picture: Picture, reach: number): number[] => {
  const found: number[] = [];
  for (let y = 0; y < picture.height; y++) {
    for (let x = 0; x < picture.width; x++) {
      let transparent = true;
      for (let dy = -reach; dy <= reach && transparent; dy++) {
        for (let dx = -reach; dx <= reach && transparent; dx++) {
          const nearX = Math.max(0, Math.min(picture.width - 1, x + dx));
          const nearY = Math.max(0, Math.min(picture.height - 1, y + dy));
          transparent = alphaAt(picture, nearX, nearY) === 0;
        }
      }
      if (transparent) {
        found.push(y * picture.width + x);
      }
    }
  }
  return found;
};

/** Colours are multiplied by alpha, so one that is more than it adds light to what lies below. */
const addsNoLight = (name: string) => {
  const { pixels } = draw(name);
  const tooLight = pixels.filter(
    (value, i) => i % 4 !== 3 && value > pixels[i | 3]!,
  );
  expect(tooLight.length).toBe(0);
};

/** The colours of a half transparent picture are rounded more, so a few land on the other side of a threshold. */
const HALF_TRANSPARENT_TOLERANCE = 1200;

/** Half as many shades move the lines of an engraving by up to a fifth of a pixel, so their edges are lighter or darker. */
const MOVED_EDGES = 0.2 * 128;

const looksTheSameHalfTransparent = (name: string) => {
  const whole = draw(`${name}, colours`);
  const half = {
    ...whole,
    pixels: whole.pixels.map((value) => Math.round((value * 128) / 255)),
  };
  expect(
    differing(
      half,
      draw(`${name}, half transparent colours`),
      name.startsWith("engraving") ? MOVED_EDGES : 2 * ROUNDING,
    ),
  ).toBeLessThanOrEqual(HALF_TRANSPARENT_TOLERANCE);
};

describe("every shader", () => {
  for (const type of AVAILABLE_SHADERS) {
    // What Mask To is on is only a mask: its colours don't show.
    const own = type === "mask_to" ? draw("mask picture") : original;

    test(
      `${type} changes ${CHANGES_NOTHING.includes(type) ? "nothing by default" : "the picture"}`,
      () => {
        const count = differing(own, draw(type), COLOUR_TOLERANCE);
        if (CHANGES_NOTHING.includes(type)) {
          expect(count).toBe(0);
        } else {
          expect(count).toBeGreaterThan(PIXEL_TOLERANCE);
        }
      },
    );

    test(`${type} at dry/wet 0 gives the original back`, () => {
      expect(differing(own, draw(`${type} off`), 0)).toBe(0);
    });

    test(`${type} at dry/wet 0.5 is halfway`, () => {
      const all = draw(type).pixels;
      const halfway = {
        ...own,
        pixels: own.pixels.map((value, i) => (value + all[i]!) / 2),
      };
      expect(differing(halfway, draw(`${type} half on`), ROUNDING)).toBe(0);
    });

    // One takes every pixel from elsewhere, one runs down all of the picture, and one moves lines far to the side: see
    // kaleidoscope, drip and vhs below.
    if (!["kaleidoscope", "drip", "vhs"].includes(type)) {
      test(`${type} keeps transparent transparent`, () => {
        const places = transparentPixels(original, REACH[type] ?? 0);
        expect(places.length).toBeGreaterThan(1000);
        const { pixels } = draw(type);
        const coloured = places.filter((i) =>
          [0, 1, 2, 3].some((channel) => pixels[i * 4 + channel]! > ROUNDING),
        );
        expect(coloured.length).toBe(0);
      });
    }

    test(`${type} adds no light`, () => {
      addsNoLight(type);
      addsNoLight(`${type} with less of the colours than of alpha`);
    });

    // These show through what is half transparent: see drop_shadow and outer_glow below.
    if (type !== "drop_shadow" && type !== "outer_glow") {
      test(`${type} gives a half transparent picture the same colours`, () => {
        looksTheSameHalfTransparent(type);
      });
    }

    test(`${type} does the same on a layer as on the scene`, () => {
      expect(
        differing(draw(type), draw(`${type} on a layer`), ROUNDING),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    });

    test(`${type} looks the same in an old file`, () => {
      const now = type === "luma_key" ? "luma_key with one threshold" : type;
      expect(
        differing(draw(now), draw(`${type} in an old file`), ROUNDING),
      ).toBe(0);
    });

    test(`${type} shows on the screen as it is exported`, () => {
      const exported = draw(type);
      const onBlack = Uint8Array.from(exported.pixels, (value, i) =>
        i % 4 === 3 ? 255 : value,
      );
      expect(
        differing(
          { ...exported, pixels: onBlack },
          drawings[type]!.screen,
          COLOUR_TOLERANCE,
        ),
      ).toBeLessThanOrEqual(SCREEN_TOLERANCE);
    });
  }
});

describe("a hidden shader isn't there", () => {
  for (const name in HIDDEN) {
    test(name, () => {
      const [hidden, same] = [`hidden: ${name}`, `the same as hidden: ${name}`].map(
        (scene) => drawings[scene]!,
      );
      expect(differing(hidden!.picture, same!.picture, 0)).toBe(0);
      expect(differing(hidden!.screen, same!.screen, 0)).toBe(0);
      expect(hidden!.drawCalls).toBe(same!.drawCalls);
    });
  }

  test("and one that is shown takes work", () => {
    for (const on of ["a layer", "the scene"]) {
      expect(drawings[`hidden: and shown again, on ${on}`]!.drawCalls).toBeGreaterThan(
        drawings[`hidden: while it plays, on ${on}`]!.drawCalls,
      );
    }
  });
});

describe("other values", () => {
  for (const name in OTHER_VALUES) {
    test(`add no light: ${name}`, () => {
      addsNoLight(name);
      addsNoLight(`${name}, colours`);
    });

    test(`give a half transparent picture the same colours: ${name}`, () => {
      looksTheSameHalfTransparent(name);
    });
  }
});

describe("adjustment with an alpha above 1", () => {
  const colours = () => draw("opaque colours");

  test("changes nothing where all is opaque", () => {
    expect(differing(colours(), draw("opaque colours, alpha 2"), ROUNDING)).toBe(0);
  });

  test("makes what is half transparent opaque, in its own colours", () => {
    // Half of 8 bits, taken twice.
    expect(
      differing(colours(), draw("half transparent colours, alpha 2"), 2 * ROUNDING),
    ).toBe(0);
  });
});

describe("the next shader gets the same in floats as in 8 bits", () => {
  for (const name in BEYOND) {
    test(name, () => {
      const inFloats = draw(`${name} in floats`);
      expect(differing(inFloats, original, ROUNDING)).toBeGreaterThan(1000);
      expect(differing(inFloats, draw(name), ROUNDING)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    });
  }
});

describe("luma_key hides what is light", () => {
  const BELOW = [200, 60, 120];

  /** How much of the grey at `x` stays. */
  const staying = (
    x: number,
    [low, top, not]: (typeof LUMA_KEYS)[string],
  ): number => {
    const light = x / (original.width - 1);
    const [from, to] = [Math.min(low, top), Math.max(low, top)];
    const hidden = light >= to ? 1 : light <= from ? 0 : (light - from) / (to - from);
    return not ? hidden : 1 - hidden;
  };

  for (const [name, values] of Object.entries(LUMA_KEYS)) {
    /** The greys are in the first 40 rows. */
    const isAsExpected = (
      picture: Picture,
      expectedAt: (grey: number, stays: number) => number[],
    ) => {
      for (let x = 0; x < picture.width; x++) {
        const grey = Math.round((255 * x) / (picture.width - 1));
        const i = (20 * picture.width + x) * 4;
        const actual = picture.pixels.slice(i, i + 4);
        expectedAt(grey, staying(x, values)).forEach((value, channel) => {
          // Where the range is soft, a shade of grey is more than one of what stays.
          expect(Math.abs(actual[channel]! - value)).toBeLessThanOrEqual(3);
        });
      }
    };

    test(`on a layer above another: ${name}`, () => {
      isAsExpected(
        draw(`luma_key on a layer above another, ${name}`),
        (grey, stays) => [
          ...BELOW.map((below) => grey * stays + below * (1 - stays)),
          255,
        ],
      );
    });

    test(`on the scene: ${name}`, () => {
      const drawing = `luma_key on the scene, ${name}`;
      isAsExpected(draw(drawing), (grey, stays) => [
        grey * stays,
        grey * stays,
        grey * stays,
        255 * stays,
      ]);
      isAsExpected(drawings[drawing]!.screen, (grey, stays) => [
        grey * stays,
        grey * stays,
        grey * stays,
        255,
      ]);
    });
  }
});

describe("halftone", () => {
  const averageOf = (picture: Picture, left: number, right: number): number => {
    let sum = 0;
    for (let y = 0; y < picture.height; y++) {
      for (let x = left; x < right; x++) {
        sum += picture.pixels[(y * picture.width + x) * 4]!;
      }
    }
    return sum / picture.height / (right - left);
  };

  for (const name of [
    "halftone of greys",
    "halftone of greys, soft",
    "halftone of greys, cmyk",
    "halftone without a size",
  ]) {
    test(`is as light as the picture: ${name}`, () => {
      const greys = draw("mask picture");
      for (let left = 0; left < greys.width; left += 50) {
        const expected = averageOf(greys, left, left + 50);
        const actual = averageOf(draw(name), left, left + 50);
        expect(Math.abs(actual - expected)).toBeLessThan(6);
      }
    });
  }

  /** The dots of `b` that are `x` to the right and `y` below those of `a`, within a part of `a`. */
  const differingDots = (
    a: Picture,
    b: Picture,
    [left, top, right, bottom]: [number, number, number, number],
    x = 0,
    y = 0,
  ): number => {
    let count = 0;
    for (let row = top; row < bottom; row++) {
      for (let column = left; column < right; column++) {
        const i = (row * a.width + column) * 4;
        const j = ((row + y) * b.width + column + x) * 4;
        count += Number(Math.abs(a.pixels[i]! - b.pixels[j]!) > ROUNDING);
      }
    }
    return count;
  };

  for (const mode of ["one colour", "cmyk"]) {
    test(`the grid is at 45 degrees by default: ${mode}`, () => {
      const dots = draw(`halftone of one grey, ${mode}`);
      const moved = (x: number, y: number) =>
        differingDots(dots, dots, [20, 20, 280, 180], x, y);
      expect(moved(10, 10)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      expect(moved(-10, 10)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      // Between the dots.
      expect(moved(10, 0)).toBeGreaterThan(10_000);
    });
  }

  test("the dots stay in place when the layer is resized", () => {
    // The smaller one is from 75 to 225, and from 50 to 150.
    const count = differingDots(
      draw("halftone, flat"),
      draw("halftone, small"),
      [75, 50, 225, 150],
    );
    expect(count).toBe(0);
  });

  test("the dots move with the layer, also when part of it is outside", () => {
    const count = differingDots(
      draw("halftone, flat"),
      draw("halftone, partly outside"),
      [90, 0, 300, 140],
      -90,
      60,
    );
    expect(count).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });

  for (const name of [
    "halftone, one colour, transparent",
    "halftone, one colour, on white",
    "halftone, cmyk, transparent",
    "halftone, cmyk, on white",
  ]) {
    test(`a half transparent picture gets the same dots, half transparent: ${name}`, () => {
      const whole = draw(name);
      const half = {
        ...whole,
        pixels: whole.pixels.map((value) => Math.round((value * 128) / 255)),
      };
      // The colours of a half transparent picture are rounded more.
      expect(differing(half, draw(`${name}, half`), 2 * ROUNDING)).toBe(0);
    });
  }

  for (const name of ["halftone-cmyk", "halftone-transparent"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) =>
        i % 4 === 3 ? 255 : value,
      );
      expect(
        differing({ ...picture, pixels: onBlack }, screen, ROUNDING),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    });
  }
});

describe("engraving", () => {
  /** Of its red, from 0 to 255, in a part of it. */
  const averageOf = ({ width, pixels }: Picture, [left, top, right, bottom]: number[]): number => {
    let sum = 0;
    for (let y = top!; y < bottom!; y++) {
      for (let x = left!; x < right!; x++) sum += pixels[(y * width + x) * 4]!;
    }
    return sum / (bottom! - top!) / (right! - left!);
  };
  const redAt = ({ width, pixels }: Picture, x: number, y: number): number => pixels[(y * width + x) * 4]!;

  for (const name in ODD_ENGRAVINGS) {
    test(`white gives no line, and black is solid ink: ${name}`, () => {
      for (const [colour, value] of [["white", 255], ["black", 0]] as const) {
        const { pixels } = draw(`engraving of ${colour}, ${name}`);
        expect(pixels.filter((one, i) => i % 4 < 3 && one !== value).length).toBe(0);
      }
      addsNoLight(`engraving, ${name}`);
    });
  }

  for (const how of ["", ", crossed", ", bent", ", closer than pixels"]) {
    test(`is as light as the picture, with a contrast of 1: greys${how}`, () => {
      const [greys, lines] = [draw("mask picture"), draw(`engraving of greys${how}`)];
      for (let left = 0; left < greys.width; left += 50) {
        const part = [left, 0, left + 50, greys.height];
        expect(Math.abs(averageOf(lines, part) - averageOf(greys, part))).toBeLessThan(6);
      }
    });
  }

  test("the lines are level at an angle of 0, and upright at 90", () => {
    const [level, upright] = [draw("engraving of one grey"), draw("engraving of one grey, upright")];
    let wrong = 0;
    for (let y = 20; y < 180; y++) {
      for (let x = 20; x < 280; x++) {
        wrong += Number(Math.abs(redAt(level, x, y) - redAt(level, 20, y)) > ROUNDING);
        wrong += Number(Math.abs(redAt(level, x, y) - redAt(level, x, y + 10)) > ROUNDING);
        wrong += Number(Math.abs(redAt(upright, x, y) - redAt(upright, x, 20)) > ROUNDING);
        wrong += Number(Math.abs(redAt(upright, x, y) - redAt(upright, x + 10, y)) > ROUNDING);
      }
    }
    expect(wrong).toBe(0);
    // The middle of a line is in the middle of the scene.
    expect(redAt(level, 150, 100)).toBe(0);
    expect(redAt(level, 150, 105)).toBe(255);
  });

  test("lines closer than a pixel are an even grey, without a pattern", () => {
    const { pixels } = draw("engraving of one grey, closer than pixels");
    expect(pixels.filter((value, i) => i % 4 < 3 && Math.abs(value - 128) > ROUNDING).length).toBe(0);
  });

  test("a second set crosses the first where it is dark enough", () => {
    const plain = draw("engraving of one grey");
    expect(differing(plain, draw("engraving of one grey, a high threshold"), 0)).toBe(0);
    expect(differing(plain, draw("engraving of one grey, a low threshold"), ROUNDING)).toBeGreaterThan(5000);
  });

  test("lines bend where light meets dark, up or down, and are whole there", () => {
    /** How far up the line that has its middle at 100 has gone at `x`. */
    const middleAt = (picture: Picture, x: number): number => {
      let y = 100;
      for (let at = 150; at !== x; at += Math.sign(x - at)) {
        let [sum, ink] = [0, 0];
        for (let near = Math.round(y) - 4; near <= Math.round(y) + 4; near++) {
          const dark = 255 - redAt(picture, at, near);
          sum += dark * (near + 0.5);
          ink += dark;
        }
        expect(ink).toBeGreaterThan(0);
        y = sum / ink - 0.5;
      }
      return y;
    };
    const isLevel = middleAt(draw("engraving of light and dark"), 60);
    const bent = middleAt(draw("engraving of light and dark, bent"), 60);
    const other = middleAt(draw("engraving of light and dark, bent the other way"), 60);
    expect(Math.abs(isLevel - 100)).toBeLessThan(1);
    expect(bent).toBeLessThan(97);
    expect(other).toBeGreaterThan(103);
  });

  test("without paper there is the same ink on nothing", () => {
    const [paper, none] = [draw("engraving, on white"), draw("engraving, on nothing")];
    const onWhite = {
      ...none,
      pixels: none.pixels.map((value, i) => (i % 4 === 3 ? 255 : value + 255 - none.pixels[i | 3]!)),
    };
    expect(differing(paper, onWhite, ROUNDING)).toBe(0);
    expect(none.pixels.some((value, i) => i % 4 === 3 && value === 0)).toBe(true);
  });

  test("there is paper only where the layer is, as transparent as that", () => {
    const { width, height, pixels } = draw("engraving, of a half transparent layer");
    let wrong = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const isInside = x >= 75 && x < 225 && y >= 50 && y < 150;
        wrong += Number(Math.abs(pixels[(y * width + x) * 4 + 3]! - (isInside ? 128 : 0)) > 1);
      }
    }
    expect(wrong).toBe(0);
  });
});

describe("rainbow_halo", () => {
  /** From 0 for red up to 6 for red again. */
  const hueOf = (colour: number[]) => {
    const [red, green, blue] = colour as [number, number, number];
    const light = Math.max(red, green, blue);
    const strength = light - Math.min(red, green, blue);
    return strength === 0
      ? 0
      : light === red
        ? ((green - blue) / strength + 6) % 6
        : light === green
          ? 2 + (blue - red) / strength
          : 4 + (red - green) / strength;
  };

  /** The hue from 0 to 6, and how light it is, of each pixel of one row. */
  const rowOf = (name: string) => {
    const { width, pixels } = draw(name);
    return Array.from({ length: width }, (_, x) => {
      const start = (100 * width + x) * 4;
      const colour = [...pixels.slice(start, start + 3)];
      const light = Math.max(...colour);
      const strength = light - Math.min(...colour);
      return { hue: hueOf(colour), light, strength };
    });
  };

  test("runs through all hues between two, one after the other", () => {
    const row = rowOf("rainbow_halo of red and cyan");
    // Red is 0 and cyan is 3, and each side goes halfway.
    for (let x = 1; x < row.length; x++) {
      const step = row[x]!.hue - row[x - 1]!.hue;
      expect(step).toBeGreaterThan(-0.05);
      expect(step).toBeLessThan(0.2);
    }
    expect(row[0]!.hue).toBeCloseTo(0, 1);
    expect(row[149]!.hue).toBeGreaterThan(1.3);
    expect(row.at(-1)!.hue).toBeCloseTo(3, 1);
  });

  test("runs around more often with more turns", () => {
    const reds = (name: string) => {
      const row = rowOf(name).map(({ hue }) => hue < 0.5 || hue > 5.5);
      return row.filter((red, x) => red && !row[x - 1]).length;
    };
    expect(reds("rainbow_halo of red and cyan")).toBe(1);
    expect(reds("rainbow_halo of red and cyan, more turns")).toBe(3);
  });

  test("keeps how light the picture is, and its edges", () => {
    const before = rowOf("grey and blue");
    rowOf("rainbow_halo of grey and blue").forEach(({ light, strength }, x) => {
      expect(Math.abs(light - before[x]!.light)).toBeLessThanOrEqual(ROUNDING);
      expect(
        Math.abs(strength - before[x]!.strength),
      ).toBeLessThanOrEqual(ROUNDING);
    });
  });

  test("gives greys a halo when it glows, and only beside another colour", () => {
    const row = rowOf("rainbow_halo of grey and blue, glowing");
    expect(row[145]!.strength).toBeGreaterThan(100);
    expect(row[145]!.light).toBeGreaterThan(150);
    expect(row[50]!.strength).toBeLessThanOrEqual(ROUNDING);
  });

  test("adds no light when it glows", () => {
    addsNoLight("rainbow_halo-stars");
    addsNoLight("rainbow_halo of grey and blue, glowing");
  });

  test("changes nothing without turns, or without a radius", () => {
    expect(
      differing(original, draw("rainbow_halo without turns"), ROUNDING),
    ).toBe(0);
    expect(
      differing(
        draw("red and cyan"),
        draw("rainbow_halo without a radius"),
        ROUNDING,
      ),
    ).toBe(0);
  });

  test("is back at the start when it is shifted all the way", () => {
    const start = draw("rainbow_halo");
    expect(
      differing(start, draw("rainbow_halo shifted all the way"), ROUNDING),
    ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    expect(
      differing(start, draw("rainbow_halo shifted halfway"), ROUNDING),
    ).toBeGreaterThan(1000);
  });

  /** The hues on a circle within the disc, 10 pixels from its edge. */
  const aroundDisc = (arms: number, twist: number) => {
    const { width, height, pixels } = draw(
      `rainbow_halo of a disc, ${arms} arms, twist ${twist}`,
    );
    return Array.from({ length: 720 }, (_, i) => {
      const angle = (i / 720) * 2 * Math.PI;
      const x = Math.floor(width / 2 + 40 * Math.cos(angle));
      const y = Math.floor(height / 2 + 40 * Math.sin(angle));
      const start = (y * width + x) * 4;
      return hueOf([...pixels.slice(start, start + 3)]);
    });
  };
  const apart = (a: number, b: number) =>
    Math.min(Math.abs(a - b), 6 - Math.abs(a - b));
  /** How far the twist moves the hues, on average. */
  const movedBy = (arms: number, twist: number) => {
    const still = aroundDisc(arms, 0);
    const moved = aroundDisc(arms, twist).map((hue, i) => apart(hue, still[i]!));
    return moved.reduce((sum, value) => sum + value) / moved.length;
  };

  for (const arms of HALO_ARMS) {
    test(`swirls with ${arms} arms, and more with more twist`, () => {
      expect(movedBy(arms, 0.01)).toBeLessThan(0.02);
      expect(movedBy(arms, 30)).toBeGreaterThan(0.2);
      expect(movedBy(arms, 180)).toBeGreaterThan(movedBy(arms, 30) * 1.5);
    });
  }

  test("makes textures only once, for a twist, and frees them", () => {
    expect(haloTextures).toEqual({
      "as it grows": 0,
      "with a twist": 3,
      "as that grows": 3,
      removed: 0,
    });
  });

  test("swirls the other way with a twist below 0", () => {
    const hues = aroundDisc(32, 90);
    const others = aroundDisc(32, -90);
    const moved = hues.filter((hue, i) => apart(hue, others[i]!) > 0.3);
    expect(moved.length).toBeGreaterThan(200);
  });

  test("has no seam in its swirl", () => {
    for (const twist of [30, 90, -90]) {
      const hues = aroundDisc(32, twist);
      hues.forEach((hue, i) => {
        expect(apart(hue, hues.at(i - 1)!)).toBeLessThan(0.5);
      });
    }
  });

  test("swirls on a layer as on the scene, and is back at the start when it is shifted all the way", () => {
    const start = draw("rainbow_halo-twist");
    for (const name of ["on a layer", "shifted all the way"]) {
      expect(
        differing(start, draw(`rainbow_halo that twists, ${name}`), ROUNDING),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    }
  });

  test("shows on the screen as it is exported, with few arms that twist", () => {
    const { picture, screen } = drawings["rainbow_halo-stars"]!;
    const onBlack = picture.pixels.map((value, i) =>
      i % 4 === 3 ? 255 : value,
    );
    expect(
      differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
    ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });
});

describe("moire", () => {
  const flat = "moire over one colour";
  const changed = (name: string) =>
    differing(draw(flat), draw(name), 127) / (original.width * original.height);
  /** How much of the picture is hit, as an average. */
  const hit = (name: string): number => {
    const { pixels } = draw(name);
    const plain = draw("one colour everywhere").pixels[0]!;
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) sum += 1 - pixels[i]! / plain;
    return (sum * 4) / pixels.length;
  };
  /** The pixels of `b` that differ from those of `a` that `from` names. */
  const differingFrom = (
    a: Picture,
    b: Picture,
    [left, top, right, bottom]: [number, number, number, number],
    from: (x: number, y: number) => [number, number],
  ): number => {
    let count = 0;
    for (let y = top; y < bottom; y++) {
      for (let x = left; x < right; x++) {
        const [fromX, fromY] = from(x, y);
        count += Number(
          a.pixels[(fromY * a.width + fromX) * 4] !==
            b.pixels[(y * b.width + x) * 4],
        );
      }
    }
    return count;
  };

  test("moves without jumps: a small step changes little, a large one much", () => {
    expect(changed("moire with a little more detail")).toBeLessThan(0.05);
    expect(changed("moire with the next detail")).toBeGreaterThan(0.3);
    expect(
      differing(
        draw("moire just before the next detail"),
        draw("moire with the next detail"),
        127,
      ) / draw(flat).pixels.length,
    ).toBeLessThan(0.05 / 4);
    expect(changed("moire shifted a little")).toBeLessThan(0.05);
    expect(changed("moire shifted halfway")).toBeGreaterThan(0.3);
  });

  test("is back at the start when it is shifted all the way", () => {
    expect(changed("moire shifted all the way")).toBe(0);
  });

  test("depends on nothing random", () => {
    expect(changed("moire that begins with something else")).toBe(0);
  });

  test("hits as much as the strength says", () => {
    expect(hit("moire of strength 0")).toBe(0);
    expect(hit("moire of strength 1")).toBe(1);
    expect(hit(flat)).toBeCloseTo(0.35, 1);
    expect(hit("moire, soft")).toBeCloseTo(0.35, 1);
  });

  test("moves by whole cells", () => {
    // 20 pixels to the right, and 10 up.
    expect(
      differingFrom(
        draw(flat),
        draw("moire moved"),
        [20, 0, 300, 190],
        (x, y) => [x - 20, y + 10],
      ),
    ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });

  test("is the same pattern in cells of any size", () => {
    expect(
      differingFrom(
        draw("moire at the corner"),
        draw("moire at the corner, large"),
        [0, 0, 300, 200],
        (x, y) => [Math.floor(x / 4), Math.floor(y / 4)],
      ),
    ).toBe(0);
  });

  test("lets what is below show through its holes, and only there", () => {
    const { pixels } = draw("moire, transparent and soft, colours");
    const alphas = pixels.filter((_, i) => i % 4 === 3);
    expect(Math.min(...alphas)).toBe(0);
    expect(Math.max(...alphas)).toBe(255);
    for (const name of ["moire", "moire, light and soft"]) {
      const all = draw(`${name}, colours`).pixels;
      expect(all.every((value, i) => i % 4 !== 3 || value === 255)).toBe(true);
    }
  });

  for (const name of ["moire-transparent", "moire-displace"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) =>
        i % 4 === 3 ? 255 : value,
      );
      expect(
        differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    });
  }
});

describe("anaglyph", () => {
  const COLOUR = [200, 60, 120];
  const [WHITE, SMALL] = [
    { colour: [255, 255, 255], left: 100, top: 60, right: 200, bottom: 140 },
    { colour: COLOUR, left: 75, top: 50, right: 225, bottom: 150 },
  ];

  /** How many pixels aren't red from `size` to the left and the rest from `size` to the right, each where it is. */
  const wrong = (
    name: string,
    colourAt: (x: number, y: number) => number[] | undefined,
    size: number,
    alpha = 255,
  ): number => {
    const { width, height, pixels } = draw(name);
    let count = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [red, cyan] = [colourAt(x - size, y), colourAt(x + size, y)];
        const expected = [
          red?.[0] ?? 0,
          cyan?.[1] ?? 0,
          cyan?.[2] ?? 0,
          red || cyan ? 255 : 0,
        ];
        const i = (y * width + x) * 4;
        count += Number(
          expected.some(
            (value, channel) =>
              Math.abs(pixels[i + channel]! - (value * alpha) / 255) > ROUNDING,
          ),
        );
      }
    }
    return count;
  };
  const inside =
    ({ colour, left, top, right, bottom }: typeof WHITE) =>
    (x: number, y: number) =>
      x >= left && x < right && y >= top && y < bottom ? colour : undefined;

  for (const [name, size] of [
    ["", 20],
    [", with a size below 0", -20],
  ] as const) {
    test(`is wherever a copy is, and nowhere else${name}`, () => {
      expect(wrong(`anaglyph of a rectangle${name}`, inside(WHITE), size)).toBe(0);
    });

    test(`goes past the edges of its layer${name}`, () => {
      expect(wrong(`anaglyph of a small layer${name}`, inside(SMALL), size)).toBe(0);
      expect(
        wrong(`anaglyph of a small layer, on the scene${name}`, inside(SMALL), size),
      ).toBe(0);
    });
  }

  for (const [how, size] of [
    ["under a shader on the scene", 20],
    ["between other shaders", 20],
    ["from a modulator", -20],
  ] as const) {
    test(`isn't cut off ${how}`, () => {
      expect(wrong(`anaglyph of a small layer, ${how}`, inside(SMALL), size)).toBe(0);
    });
  }

  test("leaves what is half transparent as it is, also where only one copy is", () => {
    const name = "anaglyph of a half transparent colour";
    expect(wrong(name, inside(SMALL), 20, 128)).toBe(0);
    addsNoLight(name);
  });

  test("changes nothing without a size", () => {
    expect(differing(original, draw("anaglyph without a size"), 0)).toBe(0);
  });

  /** As `paintPlaces` has it. */
  const placeAt = (x: number, y: number) => [
    (255 * (x + 0.5)) / original.width,
    (255 * (y + 0.5)) / original.height,
    128,
  ];
  const within = (x: number) => Math.max(0, Math.min(original.width - 1, x));

  for (const size of [20, -20]) {
    test(`the edges go on where the picture ends with the scene: ${size}`, () => {
      for (const on of ["", " on the scene"]) {
        expect(
          wrong(`anaglyph of places${on}, ${size}`, (x, y) => placeAt(within(x), y), size),
        ).toBe(0);
      }
    });

    test(`the copies of what is outside the scene reach into it: ${size}`, () => {
      expect(
        wrong(
          `anaglyph of places, partly outside, ${size}`,
          (x, y) => (x + 60 < original.width ? placeAt(x + 60, y) : undefined),
          size,
        ),
      ).toBe(0);
    });
  }

  test("shows on the screen as it is exported, over another layer", () => {
    const { picture, screen } = drawings["anaglyph-transparent"]!;
    const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
    expect(
      differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
    ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    addsNoLight("anaglyph-transparent");
  });
});

describe("drop_shadow", () => {
  type Rectangle = [left: number, top: number, right: number, bottom: number];
  const RECTANGLE: Rectangle = [100, 60, 200, 140];
  const SMALL: Rectangle = [75, 50, 225, 150];
  const isIn = ([left, top, right, bottom]: Rectangle, x: number, y: number) =>
    x >= left && x < right && y >= top && y < bottom;
  const moved = ([left, top, right, bottom]: Rectangle, x: number, y: number) =>
    [left + x, top + y, right + x, bottom + y] as Rectangle;

  /** How many pixels are less or more opaque than they should be. */
  const wrong = (
    name: string,
    alphaOf: (x: number, y: number) => number,
  ): number => {
    const picture = draw(name);
    let count = 0;
    for (let y = 0; y < picture.height; y++) {
      for (let x = 0; x < picture.width; x++) {
        const difference = alphaAt(picture, x, y) - alphaOf(x, y);
        count += Number(Math.abs(difference) > ROUNDING);
      }
    }
    return count;
  };

  const isOpaqueIn = (name: string, ...rectangles: Rectangle[]) =>
    expect(
      wrong(name, (x, y) =>
        rectangles.some((rectangle) => isIn(rectangle, x, y)) ? 255 : 0,
      ),
    ).toBe(0);

  for (const [name, [x, y]] of Object.entries(SHADOW_PLACES)) {
    test(`falls ${name}, and has a hard edge at softness 0`, () => {
      isOpaqueIn(
        `drop_shadow that falls ${name}`,
        RECTANGLE,
        moved(RECTANGLE, x, y),
      );
    });
  }

  for (const how of [
    "",
    ", on the scene",
    ", under a shader on the scene",
    ", moved by a modulator",
  ]) {
    test(`isn't cut off where its layer ends${how}`, () => {
      isOpaqueIn(
        `drop_shadow of a small layer${how}`,
        SMALL,
        moved(SMALL, 60, 60),
      );
    });
  }

  for (const softness of [1, 7, 8, 20, 60]) {
    test(`fades evenly, as far as it is soft: ${softness}`, () => {
      const picture = draw(`drop_shadow of softness ${softness}`);
      // To the right of the layer, in the middle of its height, and to the left the same.
      const fading = Array.from({ length: 75 }, (_, i) =>
        alphaAt(picture, 225 + i, 100),
      );
      const other = Array.from({ length: 75 }, (_, i) =>
        alphaAt(picture, 74 - i, 100),
      );
      expect(fading[0]!).toBeGreaterThan(255 * 0.2);
      expect(fading[0]!).toBeLessThan(255 / 2);
      expect(fading[Math.floor(softness / 2)]!).toBeGreaterThan(ROUNDING);
      expect(fading[Math.ceil(softness) + 1]!).toBeLessThanOrEqual(ROUNDING);
      fading.forEach((alpha, i) => {
        expect(Math.abs(alpha - other[i]!)).toBeLessThanOrEqual(ROUNDING);
        const step = (fading[i - 1] ?? 255 / 2) - alpha;
        expect(step).toBeGreaterThanOrEqual(0);
        // At the edge a normal distribution of this width falls the fastest.
        expect(step).toBeLessThanOrEqual((255 * 1.3) / (softness + 1) + ROUNDING);
      });
    });
  }

  test("is as opaque as its strength says", () => {
    expect(
      wrong("drop_shadow, half as strong", (x, y) =>
        isIn(RECTANGLE, x, y)
          ? 255
          : isIn(moved(RECTANGLE, 20, 0), x, y)
            ? 128
            : 0,
      ),
    ).toBe(0);
  });

  test("is lighter below what is half transparent, and shows through it", () => {
    const name = "drop_shadow of a half transparent colour";
    expect(
      wrong(name, (x, y) => {
        const [own, below] = [
          isIn(SMALL, x, y),
          isIn(moved(SMALL, 20, 0), x, y),
        ];
        return own && below ? 192 : own || below ? 128 : 0;
      }),
    ).toBe(0);
    // Black adds nothing to the colours.
    const [before, { pixels }] = [
      draw("half transparent colour, small").pixels,
      draw(name),
    ];
    expect(
      pixels.filter(
        (value, i) => i % 4 !== 3 && Math.abs(value - before[i]!) > ROUNDING,
      ).length,
    ).toBe(0);
  });

  for (const after of ["", ", after another shader"]) {
    test(`comes from what is outside the scene too${after}`, () => {
      isOpaqueIn(
        `drop_shadow of what is partly outside${after}`,
        [0, 60, 50, 140],
        [70, 60, 170, 140],
      );
    });
  }

  test("shows on the screen as it is exported, hard and in a colour", () => {
    const { picture, screen } = drawings["drop_shadow-colour"]!;
    const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
    expect(
      differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
    ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    addsNoLight("drop_shadow-colour");
  });
});

type Rectangle = [left: number, top: number, right: number, bottom: number];
const HALF = 128;

/** How many pixels are less or more opaque than what is there says. The first that has the pixel counts. */
const wrong = (name: string, ...parts: [Rectangle, alpha: number][]) => {
  const picture = draw(name);
  let count = 0;
  for (let y = 0; y < picture.height; y++) {
    for (let x = 0; x < picture.width; x++) {
      const part = parts.find(
        ([[left, top, right, bottom]]) =>
          x >= left && x < right && y >= top && y < bottom,
      );
      const difference = alphaAt(picture, x, y) - (part?.[1] ?? 0);
      count += Number(Math.abs(difference) > ROUNDING);
    }
  }
  return count;
};
const pixelAt = ({ width, pixels }: Picture, x: number, y: number) => [
  ...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 4),
];
const colourAt = (name: string, x: number, y: number) =>
  pixelAt(draw(name), x, y);
const isNear = (colour: number[], expected: number[]) =>
  colour.forEach((value, i) =>
    expect(Math.abs(value - expected[i]!)).toBeLessThanOrEqual(ROUNDING),
  );

describe("onion_skin", () => {
  const rowAt = (x: number): Rectangle => [x - 30, 80, x + 30, 120];

  test("leaves copies where the layer was, and only the last ones", () => {
    expect(
      wrong(
        "onion_skin on a layer that moves",
        [rowAt(250), 255],
        [rowAt(180), HALF],
        [rowAt(110), HALF],
      ),
    ).toBe(0);
    // They have the colour of the layer.
    isNear(colourAt("onion_skin on a layer that moves", 110, 100), [100, 30, 60, HALF]);
  });

  for (const name in SAME_ONIONS) {
    test(`leaves the same copies ${name}`, () => {
      expect(
        differing(
          draw("onion_skin on a layer that moves"),
          draw(`onion_skin ${name}`),
          ROUNDING,
        ),
      ).toBe(0);
    });
  }

  for (const name of [
    "time jumps back",
    "hidden and shown again",
    "the shader hidden and shown again on a layer",
    "the shader hidden and shown again on the scene",
    "the shader hidden and shown again before anything is drawn",
    "in an export that just began",
  ]) {
    test(`has no copies: ${name}`, () => {
      expect(
        differing(
          draw("a small layer on the right"),
          draw(`onion_skin, ${name}`),
          ROUNDING,
        ),
      ).toBe(0);
    });
  }

  test("fades with age", () => {
    // Of 20 steps, 5 and 15 are over.
    expect(
      wrong(
        "onion_skin that fades",
        [rowAt(250), 255],
        [rowAt(180), HALF * 0.75],
        [rowAt(110), HALF * 0.25],
      ),
    ).toBe(0);
  });

  test("keeps the place of a layer that leaves the scene, grows, or shrinks to nothing", () => {
    expect(
      wrong(
        "onion_skin of a layer that leaves the scene",
        [[220, 0, 280, 20], 255],
        [[90, 60, 210, 140], HALF],
      ),
    ).toBe(0);
    for (const name of ["shrinks to nothing", "outside"]) {
      const scene = `onion_skin of a layer ${name === "outside" ? "" : "that "}${name}`;
      expect(wrong(scene, [rowAt(180), HALF], [rowAt(110), HALF])).toBe(0);
    }
  });

  test("can be in front, and have a tint", () => {
    expect(wrong("onion_skin in front", [rowAt(250), 255], [rowAt(110), HALF])).toBe(0);
    isNear(colourAt("onion_skin in front", 250, 100), [100, 30, 160, 255]);
    // The lightest of the layer's colours is 200.
    isNear(colourAt("onion_skin with a tint", 180, 100), [0, 0, 200, 255]);
    isNear(colourAt("onion_skin with a tint", 250, 100), [200, 60, 120, 255]);
  });

  test("a shadow after it falls from the copies too", () => {
    const below = (x: number): Rectangle => [x - 30, 130, x + 30, 170];
    expect(
      wrong(
        "drop_shadow after onion_skin",
        [rowAt(250), 255],
        [rowAt(180), HALF],
        [rowAt(110), HALF],
        [below(250), 255],
        [below(180), HALF],
        [below(110), HALF],
      ),
    ).toBe(0);
  });

  for (const name of ["onion_skin-moved", "onion_skin-front"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
      expect(
        differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      addsNoLight(name);
    });
  }

  test("has one texture more than copies, and frees them", () => {
    expect(textures).toEqual({
      one: 3,
      "two on the same layer": 6,
      "one of them hidden": 3,
      "shown again": 6,
      "one of them with fewer copies": 5,
      "the layer hidden": 0,
      "the layer shown again": 5,
      "during an export": 10,
      "after the export": 5,
      "time jumps back, and a moment later": 5,
      "one of them removed": 3,
      "one that compares with step 4": 5,
      "with a shorter delay": 2,
      "one that drags": 8,
      "with larger blocks": 8,
      "during an export of that": 16,
      "after that export": 8,
      "that one hidden": 0,
      "that one shown again": 8,
      "one that zooms its last result": 2,
      "steps left out": 3,
      "that zoom hidden": 0,
      "that zoom shown again": 2,
      // The picture of now, and the copies of eight steps on each page.
      "one that slices time": 2,
      "a second later": 5,
      "with a shorter length": 5,
      "during an export of the slices": 6,
      "after the export of the slices": 5,
      "time jumps back for the slices": 5,
      "the slices hidden": 0,
      "the slices shown again": 2,
      "the layer removed": 0,
    });
  });
});

describe("movement_extraction", () => {
  // It is there now from 70 to 130, and was there from 30 to 90.
  const moves: Rectangle = [90, 80, 130, 120];
  const stays: Rectangle = [70, 80, 90, 120];
  const left: Rectangle = [30, 80, 70, 120];
  const COLOUR = [200, 60, 120, 255];

  test("shows what wasn't there before, and nothing where it was", () => {
    const name = "movement_extraction on a layer that moves";
    expect(wrong(name, [moves, 255])).toBe(0);
    isNear(colourAt(name, 110, 100), COLOUR);
  });

  for (const name in SAME_MOVEMENTS) {
    test(`shows the same ${name}`, () => {
      const seen = draw(`movement_extraction ${name}`);
      expect(
        differing(draw("movement_extraction on a layer that moves"), seen, ROUNDING),
      ).toBe(0);
    });
  }

  for (const name in NO_MOVEMENTS) {
    test(`shows nothing: ${name}`, () => {
      expect(wrong(`movement_extraction, ${name}`)).toBe(0);
    });
  }

  test("what stands still can be black", () => {
    const name = "movement_extraction on black";
    expect(wrong(name, [moves, 255], [stays, 255])).toBe(0);
    isNear(colourAt(name, 110, 100), COLOUR);
    isNear(colourAt(name, 80, 100), [0, 0, 0, 255]);
  });

  test("the difference is also where it was before", () => {
    const name = "movement_extraction, the difference";
    expect(wrong(name, [moves, 255], [stays, 255], [left, 255])).toBe(0);
    isNear(colourAt(name, 110, 100), COLOUR);
    isNear(colourAt(name, 50, 100), COLOUR);
    isNear(colourAt(name, 80, 100), [0, 0, 0, 255]);
  });

  test("what is half transparent moves as much as what is opaque", () => {
    const name = "movement_extraction of something half transparent";
    expect(wrong(name, [moves, HALF])).toBe(0);
  });

  test("shows a colour that changes more than the threshold", () => {
    const name = "movement_extraction, it changes more than the threshold";
    expect(wrong(name, [[0, 0, 300, 200], 255])).toBe(0);
  });

  for (const name of ["movement_extraction-moved", "movement_extraction-difference"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
      expect(
        differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      addsNoLight(name);
    });
  }
});

describe("datamosh", () => {
  const places = () => draw("the places");
  /** How many of the pixels that aren't near an edge don't come from so far to the left and above. A pixel is a level. */
  const notFrom = (name: string, x: number, y: number) => {
    const [from, seen] = [places(), draw(name)];
    let count = 0;
    for (let row = 70; row < 130; row++) {
      for (let column = 80; column < 220; column++) {
        const expected = pixelAt(from, column - x, row - y);
        const actual = pixelAt(seen, column, row);
        count += Number(expected.some((value, i) => Math.abs(value - actual[i]!) > 4));
      }
    }
    return count;
  };
  /** Of 8400. In a few blocks nothing tells how far they moved. */
  const FEW = 400;

  test("another layer drags the picture along, as far as it moves", () => {
    expect(notFrom("datamosh of another layer", 20, 10)).toBeLessThan(FEW);
  });

  test("twice as far with twice the strength", () => {
    expect(notFrom("datamosh of another layer, twice as strong", 40, 20)).toBeLessThan(FEW);
  });

  for (const size of [4, 64]) {
    test(`on blocks of ${size}`, () => {
      expect(notFrom(`datamosh of another layer, on blocks of ${size}`, 20, 10)).toBeLessThan(FEW);
    });
  }

  test("not at all if it is slower than the threshold", () => {
    expect(notFrom("datamosh of another layer, slower than the threshold", 0, 0)).toBeLessThan(FEW);
  });

  test("half a pixel in each step adds up", () => {
    expect(notFrom("datamosh of a slow layer", 20, 0)).toBeLessThan(FEW);
  });

  for (const name in SAME_DRAGS) {
    test(`drags the same ${name}`, () => {
      expect(
        differing(draw("datamosh of another layer"), draw(`datamosh ${name}`), 0),
      ).toBe(0);
    });
  }

  for (const name in NO_DRAGS) {
    test(`drags nothing: ${name}`, () => {
      expect(differing(places(), draw(`datamosh, ${name}`), 0)).toBe(0);
    });
  }

  for (const [name, [, part]] of Object.entries(HEALINGS)) {
    test(`what changes where it is ${name}`, () => {
      const colour = [200, 60, 120].map((value) => value * (1 - part / 2));
      isNear(colourAt(`datamosh ${name}`, 150, 100), [...colour, 255]);
    });
  }

  test("a picture that stands still stays exactly as it is", () => {
    expect(
      differing(original, draw("datamosh of a picture that stands still"), 0),
    ).toBe(0);
  });

  test("a picture that loads late is there at once", () => {
    expect(differing(places(), draw("datamosh of a picture that loads late"), 0)).toBe(0);
  });

  test("what moves over nothing takes its shape along", () => {
    const [seen, truth] = ["datamosh of", ""].map((of) =>
      draw(of ? "datamosh of something that moves over nothing" : "something that moved over nothing"),
    );
    const isThere = (picture: Picture) => picture.pixels.filter((_, i) => i % 4 === 3 && picture.pixels[i]! > 128).length;
    let missing = 0;
    for (let i = 3; i < truth!.pixels.length; i += 4) {
      missing += Number(truth!.pixels[i]! - seen!.pixels[i]! > ROUNDING);
    }
    // Where something is now, something is seen. What is left behind is less than that.
    expect(missing).toBe(0);
    expect(isThere(seen!)).toBeLessThan(2 * isThere(truth!));
  });

  for (const name of ["datamosh-moved", "datamosh-guided"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
      expect(
        differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      addsNoLight(name);
    });
  }
});

describe("feedback", () => {
  const COLOUR = [200, 60, 120];
  /** What is left of a value after so many steps. */
  const left = (value: number, steps: number): number =>
    steps === 0 ? value : Math.max(0, left(value, steps - 1) * 0.9 - 0.5);
  const isLeft = (name: string, x: number, y: number, colour: number[], steps: number) =>
    isNear(colourAt(name, x, y), [...colour, 255].map((value) => left(value, steps)));

  test("goes on from its last result, a little fainter each time", () => {
    const name = "feedback to the right";
    const copies = [1, 2, 3, 4, 5].map((steps): [Rectangle, number] => [
      [80 + 10 * (steps - 1), 80, 80 + 10 * steps, 120],
      left(255, steps),
    ]);
    expect(wrong(name, [[20, 80, 80, 120], 255], ...copies)).toBe(0);
    isLeft(name, 50, 100, COLOUR, 0);
    isLeft(name, 115, 100, COLOUR, 4);
  });

  for (const name in SAME_FEEDBACKS) {
    test(`looks the same ${name}`, () => {
      expect(
        differing(draw("feedback to the right"), draw(`feedback ${name}`), ROUNDING),
      ).toBe(0);
    });
  }

  for (const name in NO_FEEDBACKS) {
    test(`shows only the picture: ${name}`, () => {
      expect(
        differing(draw("a small layer on the left"), draw(`feedback, ${name}`), 0),
      ).toBe(0);
    });
  }

  test("leaves copies where the layer was, also when it is gone", () => {
    const at = (x: number): Rectangle => [x - 30, 80, x + 30, 120];
    expect(
      wrong(
        "feedback of a layer that moves",
        [at(250), 255],
        [at(180), left(255, 1)],
        [at(110), left(255, 2)],
        [at(40), left(255, 3)],
      ),
    ).toBe(0);
    expect(wrong("feedback of a layer that is gone", [at(50), left(255, 2)])).toBe(0);
  });

  test("turns clockwise around the middle of the scene or of its layer, or around another place", () => {
    const layer: [Rectangle, number] = [[180, 80, 240, 120], 255];
    const old = left(255, 1);
    expect(wrong("feedback, a turn on the scene", layer, [[130, 130, 170, 190], old])).toBe(0);
    expect(wrong("feedback, a turn on the layer", layer, [[190, 70, 230, 130], old])).toBe(0);
    expect(wrong("feedback, a turn around its corner", layer, [[180, 120, 220, 180], old])).toBe(0);
  });

  test("gets larger or smaller around its centre", () => {
    const larger = "feedback, twice as large";
    for (const [x, y] of [[92, 100], [207, 100], [150, 62], [150, 137]] as const) {
      isLeft(larger, x, y, COLOUR, 1);
    }
    for (const [x, y] of [[87, 100], [212, 100], [150, 57], [150, 142]] as const) {
      expect(alphaAt(draw(larger), x, y)).toBe(0);
    }
    // In another hue. A tenth of the picture is seen through it, and at least half of its light.
    const smaller = "feedback, half as large, in front";
    for (const [x, y] of [[77, 100], [222, 100], [150, 52], [150, 147]] as const) {
      const [red, green, blue] = [120, 200, 60].map(
        (value, i) => Math.max(left(value, 1) + COLOUR[i]! * (1 - left(255, 1) / 255), COLOUR[i]! / 2),
      );
      isNear(colourAt(smaller, x, y), [red!, green!, blue!, 255]);
    }
    for (const [x, y] of [[72, 100], [227, 100], [150, 47], [150, 152]] as const) {
      isLeft(smaller, x, y, COLOUR, 0);
    }
  });

  test("shifts the hue in each step", () => {
    isLeft("feedback, a hue shift", 85, 100, [120, 200, 60], 1);
    isLeft("feedback, a hue shift", 95, 100, [60, 120, 200], 2);
  });

  test("on an opaque picture, what is lighter shines through", () => {
    const name = "feedback of light on dark";
    const lightAt = (name: string, x: number) => colourAt(name, x, 100)[0]!;
    expect(Math.abs(lightAt(name, 155) - left(240, 1))).toBeLessThanOrEqual(ROUNDING);
    expect(Math.abs(lightAt(name, 165) - left(240, 2))).toBeLessThanOrEqual(ROUNDING);
    expect([lightAt(name, 145), lightAt(name, 175)]).toEqual([240, 40]);
    expect(
      differing(draw("light and dark"), draw(`${name}, nothing through`), 0),
    ).toBe(0);
    const dark = 40 * (1 - left(255, 1) / 255);
    expect(
      Math.abs(lightAt(`${name}, in front`, 155) - left(240, 1) - dark),
    ).toBeLessThanOrEqual(ROUNDING);
  });

  for (const name in FADINGS) {
    for (const floats of ["", ", in floats"]) {
      test(`leaves no ghosts, even with the largest amount: ${name}${floats}`, () => {
        const { pixels } = draw(`feedback ${name}, long gone${floats}`);
        expect(pixels.reduce((a, b) => Math.max(a, b), 0)).toBe(0);
      });
    }
  }

  for (const name in LONG_FEEDBACKS) {
    test(`never turns white, or into a blur only: ${name}`, () => {
      const [picture, seen] = [draw("opaque colours"), draw(`feedback ${name}, for long`)];
      const share = ({ pixels }: Picture, counts: (channels: number[], below: number[]) => boolean) => {
        const row = 4 * WIDTH;
        let count = 0;
        for (let i = 0; i + row < pixels.length; i += 4) {
          count += Number(counts([...pixels.slice(i, i + 3)], [...pixels.slice(i + row, i + row + 3)]));
        }
        return count / (pixels.length / 4);
      };
      expect(share(seen, (channels) => Math.min(...channels) > 240)).toBeLessThan(0.1);
      const isEdge = (least: number) => (channels: number[], below: number[]) =>
        channels.some((value, i) => Math.abs(value - below[i]!) > least);
      // In front of the picture, half of its light is seen.
      expect(share(seen, isEdge(10))).toBeGreaterThan(share(picture, isEdge(20)) / 2);
    });
  }

  for (const name in ODD_FEEDBACKS) {
    test(`draws a picture with ${name}`, () => {
      const picture = draw(`feedback with ${name}`);
      addsNoLight(`feedback with ${name}`);
      const missing = original.pixels.filter(
        (alpha, i) => i % 4 === 3 && alpha - picture.pixels[i]! > ROUNDING,
      );
      expect(missing.length).toBe(0);
    });
  }

  for (const name of ["feedback-moved", "feedback-away"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
      expect(
        differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      addsNoLight(name);
    });
  }
});

describe("time_slice", () => {
  const NAME = "time_slice of an edge";
  /** Ten slices, and where the edge was that each of them shows. */
  const slices = (edgeOf: (i: number) => number): [Rectangle, number][] =>
    Array.from({ length: 10 }, (_, i) => [[Math.max(edgeOf(i), 0), 20 * i, 300, 20 * i + 20], 255]);

  test("each slice shows an earlier moment than the one above it", () => {
    expect(wrong(NAME, ...slices((i) => 150 - 15 * i))).toBe(0);
    isNear(colourAt(NAME, 200, 190), [200, 60, 120, 255]);
  });

  for (const name in SAME_SLICES) {
    test(`looks the same ${name}`, () => {
      expect(differing(draw(NAME), draw(`time_slice ${name}`), ROUNDING)).toBe(0);
    });
  }

  for (const name in NO_SLICES) {
    test(`shows only the picture of now: ${name}`, () => {
      expect(
        differing(draw("time_slice, the picture of now"), draw(`time_slice, ${name}`), 0),
      ).toBe(0);
    });
  }

  test("shows the oldest that there is until enough was seen", () => {
    expect(wrong("time_slice after five steps", ...slices((i) => 25 - 15 * i))).toBe(0);
  });

  test("goes in any direction", () => {
    const upwards = slices((i) => 15 + 15 * i);
    expect(wrong("time_slice upwards", ...upwards)).toBe(0);
    expect(wrong("time_slice to the right", [[100, 0, 300, 200], 255])).toBe(0);
    expect(wrong("time_slice to the left", [[10, 0, 300, 200], 255])).toBe(0);
    // The first slice is where the layer begins, and nothing of now is on the left of it.
    expect(wrong("time_slice to the right, of a layer", [[150, 0, 300, 200], 255])).toBe(0);
  });

  for (const [name, now] of [["time_slice, smooth", 30], ["time_slice, smooth, between two steps", 30.5]] as const) {
    test(`mixes what is between two moments: ${name}`, () => {
      const picture = draw(name);
      let count = 0;
      for (let y = 0; y < picture.height; y++) {
        const then = now - (27 * y) / (picture.height - 1);
        for (let x = 2; x < picture.width; x += 5) {
          const isFilled = (step: number) => Number(x + 0.5 >= 5 * step);
          // That of now is there too, and all others are of whole steps.
          const newer = then > 30 ? now : Math.floor(then) + 1;
          const share = (newer - then) / (newer - Math.ceil(newer - 1));
          const expected = 255 * (isFilled(newer) * (1 - share) + isFilled(Math.ceil(newer - 1)) * share);
          count += Number(Math.abs(alphaAt(picture, x, y) - expected) > ROUNDING + 1);
        }
      }
      expect(count).toBe(0);
    });
  }

  test("by brightness, what is darker shows an earlier moment", () => {
    // Where it is grey now the picture is 15 steps old, and where the shape is now it is 17.
    const [shape, grey] = [[200, 60, 120, 255], [128, 128, 128, 255]];
    const { width, height, pixels } = draw("time_slice by brightness");
    let count = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        // At the edges of the shape of now it is in between.
        if ([220, 280].some((edge) => Math.abs(x - edge) < 4) || [80, 120].some((edge) => Math.abs(y - edge) < 4)) continue;
        const expected = x >= 115 && x < 175 && y >= 80 && y < 120 ? shape : grey;
        count += Number(expected.some((value, i) => Math.abs(value - pixels[4 * (y * width + x) + i]!) > ROUNDING));
      }
    }
    expect(count).toBe(0);
  });

  test("what stands still has all its details, though the copies are smaller", () => {
    expect(differing(original, draw("time_slice, still, with small copies"), 0)).toBe(0);
  });

  test("smaller copies show the same, only less sharp", () => {
    const [whole, small] = [draw(NAME), draw("time_slice, with small copies")];
    // Only next to the edge, and between the slices.
    expect(differing(whole, small, 30)).toBeLessThan(200 * 6 + 9 * 2 * 150);
    addsNoLight("time_slice, with small copies");
  });

  for (const name in ODD_SLICES) {
    test(`draws a still picture as it is, with ${name}`, () => {
      expect(differing(original, draw(`time_slice with ${name}`), 0)).toBe(0);
    });
  }

  for (const name of ["time_slice-moved", "time_slice-slanted", "time_slice-squares"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
      expect(
        differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      addsNoLight(name);
    });
  }
});

describe("strobe", () => {
  const plain = [...draw("one colour everywhere").pixels.slice(0, 4)];
  const FLASHES: Record<string, number[]> = {
    colour: [255, 15, 195, 255],
    negative: [...plain.slice(0, 3).map((value) => 255 - value), 255],
    transparent: [0, 0, 0, 0],
  };

  for (const mode of STROBE_MODES) {
    for (const place of ["on the scene", "on a layer"]) {
      test(`flashes at the right times: ${mode}, ${place}`, () => {
        for (const moment of STROBE_TIMES) {
          const name = strobeName(mode, moment, place);
          const { pixels } = draw(name);
          const expected = moment[1] ? FLASHES[mode]! : plain;
          const wrong = pixels.filter(
            (value, i) => Math.abs(value - expected[i % 4]!) > 1,
          );
          expect([name, wrong.length]).toEqual([name, 0]);
        }
      });
    }
  }

  test("lets the layer below show while it is transparent", () => {
    expect(
      differing(original, draw("strobe, transparent, above another layer"), 0),
    ).toBe(0);
  });
});

describe("antialias", () => {
  /**
   * How far a channel is from what it would be if every pixel had as much of each side as the line gives it. Squared, as one
   * pixel that is all wrong is seen more than two that are half wrong.
   */
  const errorOf = (
    picture: Picture,
    slope: number,
    channel: number,
    above: number,
  ): number => {
    let sum = 0;
    for (let y = 0; y < picture.height; y++) {
      for (let x = 0; x < picture.width; x++) {
        const below = belowSlope(slope, x, y);
        const value = picture.pixels[(y * picture.width + x) * 4 + channel]!;
        sum += (value - 255 * below - above * (1 - below)) ** 2;
      }
    }
    return sum;
  };

  for (const slope of SLOPES) {
    test(`smooths a slope of ${slope} as the line runs`, () => {
      const name = `a slope of ${slope}`;
      expect(errorOf(draw(`antialias of ${name}`), slope, 0, 0)).toBeLessThan(
        0.6 * errorOf(draw(name), slope, 0, 0),
      );
    });

    test(`smooths an edge of alpha without a fringe: a slope of ${slope}`, () => {
      const name = `a slope of ${slope} with nothing above`;
      const drawn = draw(`antialias of ${name}`);
      expect(errorOf(drawn, slope, 3, 0)).toBeLessThan(
        0.6 * errorOf(draw(name), slope, 3, 0),
      );
      let otherColours = 0;
      for (let i = 0; i < drawn.pixels.length; i += 4) {
        const [red, green, blue, alpha] = drawn.pixels.slice(i, i + 4);
        otherColours += Number(
          Math.abs(red! - alpha!) > 1 ||
            Math.abs(green! - (alpha! * 140) / 255) > 1 ||
            blue! > 0,
        );
      }
      expect(otherColours).toBe(0);
    });
  }

  for (const name in NOTHING_TO_SMOOTH) {
    test(`leaves ${name} as it is`, () => {
      expect(differing(draw(name), draw(`antialias of ${name}`), 0)).toBe(0);
    });
  }

  test("leaves gradients as they are", () => {
    // The greys, without the edge below them.
    const greys = (picture: Picture): Picture => ({
      width: picture.width,
      height: 39,
      pixels: picture.pixels.slice(0, 39 * picture.width * 4),
    });
    expect(differing(greys(original), greys(draw("antialias")), 0)).toBe(0);
  });

  test("changes nothing at strength 0, and half as much at 0.5", () => {
    expect(differing(original, draw("antialias of strength 0"), 0)).toBe(0);
    const all = draw("antialias").pixels;
    const halfway = {
      ...original,
      pixels: original.pixels.map((value, i) => (value + all[i]!) / 2),
    };
    expect(
      differing(halfway, draw("antialias of strength 0.5"), ROUNDING),
    ).toBe(0);
  });

  test("leaves what differs by less than the threshold", () => {
    expect(
      differing(
        draw(`a slope of ${SLOPES[0]}`),
        draw("antialias below its threshold"),
        0,
      ),
    ).toBe(0);
  });
});

describe("outer_glow", () => {
  /** How opaque it is from the edges of the small layer to those of the scene, on each side. */
  const glowOf = (name: string) => {
    const picture = draw(name);
    const along = (x: number, y: number, stepX: number, stepY: number) =>
      Array.from({ length: 50 }, (_, i) =>
        alphaAt(picture, x + i * stepX, y + i * stepY),
      );
    return {
      left: along(74, 100, -1, 0),
      right: along(225, 100, 1, 0),
      up: along(150, 49, 0, -1),
      down: along(150, 150, 0, 1),
    };
  };

  const isTheSame = (a: number[], b: number[]) =>
    a.forEach((alpha, i) =>
      expect(Math.abs(alpha - b[i]!)).toBeLessThanOrEqual(ROUNDING),
    );

  for (const size of [1, 7, 20, 45]) {
    test(`is even on all sides, and ends at its size: ${size}`, () => {
      const { left, right, up, down } = glowOf(`outer_glow of size ${size}`);
      for (const side of [left, up, down]) isTheSame(side, right);
      expect(right[0]!).toBeGreaterThan(255 * 0.2);
      expect(right[0]!).toBeLessThan(255 / 2);
      expect(right[Math.floor(size / 2)]!).toBeGreaterThan(ROUNDING);
      expect(right[size + 1]!).toBeLessThanOrEqual(ROUNDING);
      right.forEach((alpha, i) =>
        expect(alpha).toBeLessThanOrEqual(right[i - 1] ?? 255),
      );
    });
  }

  for (const where of ["on the scene", "under a shader on the scene"]) {
    test(`isn't cut off where its layer ends, ${where}`, () => {
      const name = "outer_glow of size 20";
      expect(differing(draw(name), draw(`${name}, ${where}`), ROUNDING)).toBe(0);
    });
  }

  for (const strength of [0.5, 2, 4]) {
    test(`is so many times as bright, and ends at the same place: ${strength}`, () => {
      const { right } = glowOf("outer_glow of size 20");
      isTheSame(
        glowOf(`outer_glow of strength ${strength}`).right.map(
          // What it is compared with is rounded, and that is multiplied too.
          (alpha) => alpha / Math.max(strength, 1),
        ),
        right.map(
          (alpha) => Math.min(alpha * strength, 255) / Math.max(strength, 1),
        ),
      );
    });
  }

  for (const [name, before] of [
    ["without a size", "original"],
    ["without strength", "original"],
    ["without a size, half transparent", "half transparent colour, small"],
  ] as const) {
    test(`changes nothing ${name}`, () => {
      expect(differing(draw(before), draw(`outer_glow ${name}`), 0)).toBe(0);
    });
  }

  test("is weaker around what is half transparent, and shows through it", () => {
    const whole = glowOf("outer_glow of size 20").right;
    const name = "outer_glow of a half transparent colour";
    isTheSame(
      glowOf(name).right,
      whole.map((alpha) => alpha / 2),
    );
    expect(Math.abs(alphaAt(draw(name), 150, 100) - 192)).toBeLessThanOrEqual(
      ROUNDING,
    );
    addsNoLight(name);
  });

  test("shows on the screen as it is exported, fuller and in another colour", () => {
    const { picture, screen } = drawings["outer_glow-full"]!;
    const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
    expect(
      differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
    ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    addsNoLight("outer_glow-full");
  });
});

describe("edges", () => {
  const most = ({ pixels }: Picture) => pixels.reduce((a, b) => Math.max(a, b), 0);

  for (const [thickness, smoothing] of RINGS) {
    test(`a line of ${thickness} is smooth, and as thick everywhere, with a smoothing of ${smoothing}`, () => {
      const picture = draw(`edges, a ring of ${thickness} with ${smoothing}`);
      let furthest = 0;
      for (let y = 0; y < picture.height; y++) {
        for (let x = 0; x < picture.width; x++) {
          const fromLine = Math.abs(Math.hypot(x + 0.5 - 150, y + 0.5 - 100) - 50);
          const covered = Math.min(Math.max(thickness / 2 + 0.5 - fromLine, 0), 1);
          furthest = Math.max(furthest, Math.abs(alphaAt(picture, x, y) / 255 - covered));
        }
      }
      // The disc has steps, as it is made of whole pixels, and blurring pulls its edge inwards a little.
      expect(furthest).toBeLessThan(smoothing < 1 || smoothing > 4 ? 0.8 : 0.6);
    });
  }

  for (const how of ["", ", blurred much", ", soft"]) {
    test(`the end of the scene is no edge${how}`, () => {
      expect(most(draw(`edges, one colour everywhere${how}`))).toBe(0);
    });
  }

  test("nor is there one when a layer is larger than the scene", () => {
    expect(most(draw("edges, larger than the scene"))).toBe(0);
  });

  test("there is one between two colours that are as bright", () => {
    const picture = draw("edges, red on a green that is as bright");
    for (const y of [0, 100, 199]) {
      for (const x of [147, 148, 151, 152]) expect(alphaAt(picture, x, y)).toBe(255);
      for (const x of [145, 154]) expect(alphaAt(picture, x, y)).toBe(0);
    }
  });

  test("and none between two that are more alike than the threshold", () => {
    expect(most(draw("edges, more alike than the threshold"))).toBe(0);
  });

  test("the outline of a layer is an edge, on both sides of its end", () => {
    const picture = draw("edges, an outline");
    for (const x of [72, 73, 76, 77, 222, 223, 226, 227]) expect(alphaAt(picture, x, 100)).toBe(255);
    for (const x of [70, 79, 100, 220, 229]) expect(alphaAt(picture, x, 100)).toBe(0);
    for (const y of [47, 48, 51, 52, 147, 148, 151, 152]) expect(alphaAt(picture, 150, y)).toBe(255);
    for (const y of [45, 54, 145, 154]) expect(alphaAt(picture, 150, y)).toBe(0);
  });

  test("the line is as transparent as the picture", () => {
    const [whole, half] = [draw("edges, an outline"), draw("edges, an outline, half transparent")];
    const expected = {
      ...whole,
      pixels: whole.pixels.map((value) => Math.round((value * 128) / 255)),
    };
    expect(differing(expected, half, 2 * ROUNDING)).toBe(0);
  });

  for (const how of ["on the scene", "from a modulator", "under a shader on the scene"]) {
    test(`looks the same ${how}`, () => {
      const drawn = draw(`edges, an outline, ${how}`);
      expect(differing(draw("edges, an outline"), drawn, ROUNDING)).toBe(0);
    });
  }

  test("a colour behind the lines is only where the layer is", () => {
    const picture = draw("edges, an outline, on a colour");
    const at = (x: number, y: number) => [...picture.pixels.slice((y * WIDTH + x) * 4, (y * WIDTH + x + 1) * 4)];
    expect(at(150, 100)).toEqual([15, 15, 75, 255]);
    expect(at(60, 100)).toEqual([0, 0, 0, 0]);
    expect(at(73, 100)).toEqual([255, 15, 195, 255]);
  });

  test("in the colours of the picture, a line has them outside the shape too", () => {
    const { pixels } = draw("edges, an outline in the picture's colours");
    for (const x of [73, 76]) {
      [200, 60, 120, 255].forEach((value, channel) => {
        expect(Math.abs(pixels[(100 * WIDTH + x) * 4 + channel]! - value)).toBeLessThanOrEqual(ROUNDING);
      });
    }
  });

  test("moves with its layer", () => {
    const [still, moved] = [draw("edges, moving"), draw("edges, moving, moved")];
    let count = 0;
    for (let y = 40; y < 160; y++) {
      for (let x = 60; x < 240; x++) {
        const difference = alphaAt(still, x, y) - alphaAt(moved, x + 21, y - 30);
        count += Number(Math.abs(difference) > 8);
      }
    }
    expect(count).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });

  test("without a thickness only the background is left", () => {
    expect(most(draw("edges without a thickness"))).toBe(0);
    expect(differing(original, draw("edges without a thickness, over the picture"), 0)).toBe(0);
  });

  test("a threshold below 0 counts as 0", () => {
    const none = draw("edges with a threshold of 0");
    expect(differing(none, draw("edges with a threshold below 0"), 0)).toBe(0);
  });
});

describe("drip", () => {
  /** Of the layer without its drips: left, top, right and bottom. */
  const LAYER = [75, 50, 225, 150] as const;

  const isCurtain = (name: string, [left, top, right, bottom]: readonly number[]) => {
    const picture = draw(name);
    let wrong = 0;
    for (let y = 0; y < picture.height; y++) {
      for (let x = 0; x < picture.width; x++) {
        const within = x >= left! && x < right! && y >= top! && y < bottom!;
        wrong += Number(alphaAt(picture, x, y) > ROUNDING !== within);
      }
    }
    expect(wrong).toBe(0);
  };

  /** How far each column of pixels below the layer runs down. */
  const lengthsOf = (name: string): number[] => {
    const picture = draw(name);
    return Array.from({ length: LAYER[2] - LAYER[0] }, (_, i) => {
      let y = LAYER[3];
      while (y < picture.height && alphaAt(picture, LAYER[0] + i, y) > ROUNDING) y++;
      return y - LAYER[3];
    });
  };

  for (const [angle, more] of Object.entries(DRIP_ANGLES)) {
    test(`runs past the edge of its layer to one side only: ${angle}`, () => {
      isCurtain(
        `drip, a curtain at ${angle}`,
        LAYER.map((side, i) => (i < 2 ? side - more[i]! : side + more[i]!)),
      );
    });
  }

  test("runs down from a small layer when it is on the scene", () => {
    isCurtain("drip, a curtain, on the scene", [75, 50, 225, 180]);
  });

  test("without unevenness it has no gaps, however wide its columns are", () => {
    isCurtain("drip, a curtain of threads", [75, 50, 225, 180]);
    isCurtain("drip, a long curtain of narrow columns", [75, 50, 225, 200]);
  });

  test("runs into the scene from beyond it", () => {
    // The layer ends 10 pixels above the scene.
    isCurtain("drip, a curtain from beyond the scene", [75, 0, 225, 20]);
  });

  test("is as transparent as what melts, and fades", () => {
    const whole = draw("drip, a curtain at 90");
    const half = draw("drip, a curtain, half transparent");
    let before = 255;
    for (let y = 100; y < 180; y++) {
      const alpha = alphaAt(whole, 150, y);
      expect(alpha).toBeLessThanOrEqual(before);
      expect(Math.abs(alphaAt(half, 150, y) - alpha / 2)).toBeLessThanOrEqual(ROUNDING);
      before = alpha;
    }
    expect(before).toBeLessThan(150);
    addsNoLight("drip, a curtain, half transparent");
  });

  test("its drips are uneven, and none is longer than the length", () => {
    const lengths = lengthsOf("drip, ragged");
    expect(Math.max(...lengths)).toBeLessThanOrEqual(46);
    expect(Math.max(...lengths)).toBeGreaterThan(25);
    expect(new Set(lengths).size).toBeGreaterThan(10);
  });

  for (const how of ["under a shader on the scene", "a while later", "its length from a modulator"]) {
    test(`looks the same ${how}`, () => {
      expect(differing(draw("drip, ragged"), draw(`drip, ragged, ${how}`), ROUNDING)).toBe(0);
    });
  }

  test("moves with its layer", () => {
    const [still, moved] = [draw("drip, ragged"), draw("drip, ragged, moved")];
    let count = 0;
    for (let y = 40; y < 200; y++) {
      for (let x = 60; x < 240; x++) {
        const difference = alphaAt(still, x, y) - alphaAt(moved, x + 20, y - 30);
        count += Number(Math.abs(difference) > ROUNDING);
      }
    }
    expect(count).toBe(0);
  });

  test("has other drips when it is refreshed", () => {
    expect(differing(draw("drip, ragged"), draw("drip, ragged, refreshed"), ROUNDING)).toBeGreaterThan(300);
  });

  test("columns of 0 count as 1, and below 0 they are as wide as above it", () => {
    expect(differing(draw("drip with columns of 0"), draw("drip with columns of 1"), 0)).toBe(0);
    expect(differing(draw("drip with columns of -14"), draw("drip, ragged"), 0)).toBe(0);
  });

  for (const name of [
    "without a length",
    "with a length below 0",
    "of nothing bright enough",
    "of nothing dark enough",
  ]) {
    test(`gives the original back ${name}`, () => {
      expect(differing(original, draw(`drip ${name}`), 0)).toBe(0);
    });
  }

  test("what is transparent doesn't melt, and stays so with nothing above it", () => {
    for (const name of ["drip", "drip-dark", "drip-threads"]) {
      const { width, height, pixels } = draw(name);
      for (let x = 0; x < width; x++) {
        // As a drip has a shape, it can be a little beside what melts.
        const isEmpty = (y: number) =>
          Array.from({ length: 41 }, (_, i) => Math.min(Math.max(x - 20 + i, 0), width - 1)).every(
            (near) => alphaAt(original, near, y) === 0,
          );
        for (let y = 0; y < height && isEmpty(y); y++) {
          expect(pixels[(y * width + x) * 4 + 3]).toBe(0);
        }
      }
    }
  });
});

describe("vhs", () => {
  /** Of the layer: left, top, right and bottom. */
  const [LEFT, TOP, RIGHT, BOTTOM] = [75, 50, 225, 150];
  const lightAt = ({ pixels }: Picture, i: number): number =>
    0.299 * pixels[i * 4]! + 0.587 * pixels[i * 4 + 1]! + 0.114 * pixels[i * 4 + 2]!;

  test("gives the original back when all of its parts are at 0, or below", () => {
    expect(differing(original, draw("vhs, all at 0"), 0)).toBe(0);
    expect(differing(original, draw("vhs, all below 0"), 0)).toBe(0);
  });

  for (const part in VHS_PARTS) {
    test(`each part works without the others: ${part}`, () => {
      expect(differing(original, draw(`vhs, only ${part}`), ROUNDING)).toBeGreaterThan(1000);
      addsNoLight(`vhs, only ${part}`);
    });
  }

  test("only colours bleed: greys stay as they are", () => {
    expect(differing(draw("mask picture"), draw("vhs, greys that bleed"), ROUNDING)).toBe(0);
  });

  test("colours bleed to the right, and the brightness stays sharp", () => {
    const [before, after] = [draw("dull colours"), draw("vhs, dull colours that bleed")];
    let wrong = 0;
    for (let i = 0; i < before.width * before.height; i++) {
      wrong += Number(Math.abs(lightAt(before, i) - lightAt(after, i)) > ROUNDING);
    }
    expect(wrong).toBe(0);
    // The border is at 150. Most of the smear is to its right.
    const redAt = (x: number) => after.pixels[(100 * after.width + x) * 4]!;
    expect(Math.abs(redAt(140) - 150)).toBeLessThanOrEqual(ROUNDING);
    expect(redAt(155) - 100).toBeGreaterThan(15);
    expect(Math.abs(redAt(185) - 100)).toBeLessThanOrEqual(ROUNDING);
  });

  test("what bleeds goes past the right edge of its layer, and fades out", () => {
    const picture = draw("vhs, a layer that bleeds");
    let before = 255;
    for (let x = RIGHT; x < RIGHT + 40; x++) {
      const alpha = alphaAt(picture, x, 100);
      expect(alpha).toBeLessThanOrEqual(before);
      before = alpha;
    }
    expect(alphaAt(picture, RIGHT + 2, 100)).toBeGreaterThan(60);
    expect(before).toBe(0);
    expect(alphaAt(picture, 200, TOP - 1)).toBe(0);
    expect(alphaAt(picture, 200, BOTTOM)).toBe(0);
    addsNoLight("vhs, a layer that bleeds");
  });

  for (const how of ["on the scene", "from a modulator"]) {
    test(`bleeds as far ${how}`, () => {
      const count = differing(
        draw("vhs, a layer that bleeds"),
        draw(`vhs, a layer that bleeds, ${how}`),
        // The smear is made of pairs of pixels, counted from the scene or from the layer.
        3 * ROUNDING,
      );
      expect(count).toBe(0);
    });
  }

  test("what is half transparent bleeds half as much", () => {
    const whole = draw("vhs, a layer that bleeds");
    const half = {
      ...whole,
      pixels: whole.pixels.map((value) => Math.round((value * 128) / 255)),
    };
    expect(
      differing(half, draw("vhs, a layer that bleeds, half transparent"), 2 * ROUNDING),
    ).toBe(0);
  });

  test("lines move sideways as a whole, past both edges of the layer", () => {
    const picture = draw("vhs, a layer that wobbles");
    const starts: number[] = [];
    for (let y = TOP; y < BOTTOM; y++) {
      let sum = 0;
      let start = -1;
      for (let x = 0; x < picture.width; x++) {
        const alpha = alphaAt(picture, x, y);
        sum += alpha;
        if (alpha > 127 && start < 0) start = x;
      }
      expect(Math.abs(sum / 255 - (RIGHT - LEFT))).toBeLessThan(0.1);
      starts.push(start);
    }
    expect(Math.min(...starts)).toBeLessThan(LEFT - 3);
    expect(Math.max(...starts)).toBeGreaterThan(LEFT + 3);
    expect(
      differing(
        picture,
        draw("vhs, a layer that wobbles, under a shader on the scene"),
        ROUNDING,
      ),
    ).toBe(0);
  });

  test("what fills the scene goes on beyond its sides", () => {
    const flat = draw("one colour everywhere");
    expect(differing(flat, draw("vhs, the whole scene, without noise"), ROUNDING)).toBe(0);
  });

  test("moves with its layer", () => {
    const [still, moved] = [draw("vhs, worn"), draw("vhs, worn, moved")];
    let count = 0;
    for (let y = 40; y < 160; y++) {
      for (let x = 10; x < 275; x++) {
        const difference = [0, 1, 2, 3].map(
          (channel) =>
            still.pixels[(y * still.width + x) * 4 + channel]! -
            moved.pixels[((y - 30) * still.width + x + 21) * 4 + channel]!,
        );
        count += Number(difference.some((one) => Math.abs(one) > ROUNDING));
      }
    }
    expect(count).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });

  test("depends on nothing but the time of the scene, in pictures of 1/30 second", () => {
    const later = draw("vhs, worn, later");
    expect(differing(later, draw("vhs, worn, a little later still"), 0)).toBe(0);
    expect(differing(later, draw("vhs, worn, later, after other times"), 0)).toBe(0);
    expect(differing(later, draw("vhs, worn, in the next picture"), ROUNDING)).toBeGreaterThan(1000);
  });

  /** The first and the last row that isn't as it was. */
  const bandOf = (name: string): [first: number, last: number] => {
    const { width } = original;
    const rows = [...differences(draw("one colour everywhere"), draw(name))].flatMap((difference, i) =>
      difference > ROUNDING ? [Math.floor(i / width)] : [],
    );
    return [rows[0]!, rows.at(-1)!];
  };

  test("the band rolls down, or up, or stands still", () => {
    const start = bandOf("vhs, the band at the start");
    // Its place goes from -40, where it isn't seen, to 200: 0.65 of that, and a quarter more or less.
    const places = {
      "at the start": 116,
      "half a second later": 176,
      "half a second later, upwards": 56,
      "stands still": 116,
    };
    for (const [name, top] of Object.entries(places)) {
      const [first, last] = bandOf(`vhs, the band ${name}`);
      expect(first).toBeGreaterThanOrEqual(top);
      expect(first).toBeLessThan(top + 15);
      expect(last).toBeLessThan(top + 40);
      expect(last).toBeGreaterThan(Math.min(top + 30, 197));
    }
    expect(start[0]).toBeGreaterThan(100);
  });
});

describe("xerox", () => {
  const brightness = (picture: Picture): number =>
    picture.pixels.reduce((sum, value, i) => sum + (i % 4 === 3 ? 0 : value), 0) /
    (picture.width * picture.height * 3);

  test("without a generation it is a clean grey copy", () => {
    const { pixels } = original;
    const grey = {
      ...original,
      pixels: pixels.map((_, i) => {
        const [red, green, blue, alpha] = pixels.subarray(i - (i % 4), i - (i % 4) + 4);
        return i % 4 === 3 ? alpha! : Math.round(0.299 * red! + 0.587 * green! + 0.114 * blue!);
      }),
    };
    expect(differing(grey, draw("xerox, a clean grey copy"), ROUNDING)).toBe(0);
  });

  test("below 0 is as 0", () => {
    expect(differing(draw("xerox, all at 0"), draw("xerox, all below 0"), 0)).toBe(0);
  });

  test("with each generation fewer greys are left", () => {
    const greys = ["once", "five times", "fifteen times"].map((times) => {
      const { pixels } = draw(`xerox, copied ${times}`);
      return pixels.filter((value, i) => i % 4 === 0 && value > 40 && value < 215).length;
    });
    expect(greys[1]!).toBeLessThan(greys[0]! / 2);
    expect(greys[2]!).toBeLessThan(greys[1]!);
  });

  test("more exposure burns out more", () => {
    const [dark, normal, light] = ["xerox, too dark", "xerox", "xerox, too light"].map((name) =>
      brightness(draw(name)),
    );
    expect(normal! - dark!).toBeGreaterThan(5);
    expect(light! - normal!).toBeGreaterThan(5);
  });

  test("the drag moves what is on the paper, and the paper stays where the layer is", () => {
    const [still, dragged] = [draw("xerox, not dragged"), draw("xerox, dragged")];
    expect(differing(still, dragged, 100)).toBeGreaterThan(1000);
    const alphas = ({ pixels, ...rest }: Picture) => ({
      ...rest,
      pixels: pixels.map((value, i) => (i % 4 === 3 ? value : 0)),
    });
    expect(differing(alphas(still), alphas(dragged), 0)).toBe(0);
    expect(differing(dragged, draw("xerox, dragged, by a modulator"), 0)).toBe(0);
  });

  test("moves with its layer", () => {
    const [still, moved] = [draw("xerox, dragged"), draw("xerox, dragged, moved")];
    let count = 0;
    for (let y = 50; y < 150; y++) {
      for (let x = 75; x < 225; x++) {
        const difference =
          still.pixels[(y * still.width + x) * 4]! -
          moved.pixels[((y - 30) * still.width + x + 21) * 4]!;
        count += Number(Math.abs(difference) > ROUNDING);
      }
    }
    // The blurred picture is rounded elsewhere, and a hair more or less decides between black and white.
    expect(count).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });

  test("on transparent paper there is only the ink", () => {
    const [ink, page] = [draw("xerox, black ink on nothing"), draw("xerox, black ink on white")];
    const onPaper = {
      ...page,
      pixels: page.pixels.map((alpha, i) =>
        i % 4 === 3 ? alpha : page.pixels[i - (i % 4) + 3]! - ink.pixels[i - (i % 4) + 3]!,
      ),
    };
    expect(differing(onPaper, page, ROUNDING)).toBe(0);
  });

  test("a white page has the colour of the paper", () => {
    const { pixels } = draw("xerox, a white page");
    const wrong = pixels.filter((value, i) => value !== [255, 233, 192, 255][i % 4]);
    expect(wrong).toHaveLength(0);
  });

  test("the dirt stays, unless there is new dirt, by the time of the scene", () => {
    const still = draw("xerox, black ink on white");
    expect(differing(still, draw("xerox, still, later"), 0)).toBe(0);
    expect(differing(still, draw("xerox, that begins with another number"), 100)).toBeGreaterThan(100);
    const second = draw("xerox, new dirt at 0.25");
    expect(differing(second, draw("xerox, new dirt a little later"), 0)).toBe(0);
    expect(differing(second, draw("xerox, new dirt after other times"), 0)).toBe(0);
  });

  test("new dirt changes much, but not how bright the picture is", () => {
    const pictures = XEROX_TURNS.map((time) => draw(`xerox, new dirt at ${time}`));
    const average = pictures.reduce((sum, one) => sum + brightness(one), 0) / pictures.length;
    pictures.forEach((picture, i) => {
      expect(Math.abs(brightness(picture) - average)).toBeLessThan(2);
      if (i > 0) expect(differing(picture, pictures[i - 1]!, 100)).toBeGreaterThan(1000);
    });
  });
});

/** On the left and on the right. A half transparent layer has 128 for alpha. */
const isColoured = (name: string, expected: number[][], alpha = 255) => {
  const { width, pixels } = draw(name);
  expected.forEach((colour, side) => {
    const i = (100 * width + (side === 0 ? 75 : 225)) * 4;
    const all = [...colour.map((value) => (value * alpha) / 255), alpha];
    all.forEach((value, channel) => {
      expect(Math.abs(pixels[i + channel]! - value)).toBeLessThanOrEqual(
        ROUNDING,
      );
    });
  });
};

describe("bichromatic_split", () => {
  for (const [name, [, ...expected]] of Object.entries(SPLITS)) {
    test(`${name} is as worked out by hand`, () => {
      isColoured(`bichromatic_split, ${name}`, expected);
      isColoured(`bichromatic_split, ${name}, on a layer`, expected);
      isColoured(`bichromatic_split, ${name}, half transparent`, expected, 128);
    });

    test(`${name} at dry/wet 0 gives the original back`, () => {
      isColoured(`bichromatic_split, ${name}, off`, SPLIT.map((colour) => [...colour]));
    });
  }

  test("the steps can come from a modulator", () => {
    isColoured("bichromatic_split, steps from a modulator", SPLITS["4 steps"]!.slice(1) as number[][]);
  });

  test("flat has two colours, and nothing where there was nothing", () => {
    const { pixels } = draw("bichromatic_split-flat");
    const found = new Set<string>();
    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3]!;
      if (alpha === 255 || alpha === 0) found.add(pixels.slice(i, i + 4).join());
    }
    expect([...found].sort()).toEqual(["0,0,0,0", "255,176,31,255", "43,27,214,255"]);
  });
});

describe("brightness_posterize", () => {
  // One level would be a single brightness, so it counts as two, as in Posterize.
  for (const [levels, expected] of [
    [1, [0, 255]],
    [2, [0, 255]],
    [3, [0, 128, 255]],
    [6, [0, 51, 102, 153, 204, 255]],
  ] as const) {
    test(`gives as many brightnesses as it has levels: ${levels}`, () => {
      const { pixels } = draw(`brightness_posterize with ${levels} levels`);
      const found = new Set<number>();
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] === 255) {
          const brightness = Math.max(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
          // Half of 255 is rounded to 127 or to 128.
          found.add(expected.find((level) => Math.abs(level - brightness) <= 1) ?? brightness);
        }
      }
      expect([...found].sort((a, b) => a - b)).toEqual([...expected]);
    });
  }
});

describe("light_split", () => {
  for (const name of ["light_split", "light_split-inverse"]) {
    test(`black stays black, and white stays white: ${name}`, () => {
      const { width, pixels } = draw(name);
      const at = (x: number) => [...pixels.slice((20 * width + x) * 4, (20 * width + x) * 4 + 4)];
      expect(at(0)).toEqual([0, 0, 0, 255]);
      expect(at(width - 1)).toEqual([255, 255, 255, 255]);
    });
  }
});

describe("what a shader divides by can be 0", () => {
  for (const [name, [type, , counts]] of Object.entries(DIVIDED_BY)) {
    const atZero = draw(`${name} of 0`);
    const isSize = counts === 1;

    test(`which counts as ${counts}: ${name}`, () => {
      const same = draw(`${name} of what 0 counts as`);
      expect(differing(atZero, same, 0)).toBe(0);
      expect(differing(draw(`${name} of 0, from a modulator`), same, 0)).toBe(0);
    });

    test(`and below 0: ${name}`, () => {
      const same = isSize ? draw(`${name} of 7`) : atZero;
      expect(differing(draw(`${name} of -7, from a modulator`), same, 0)).toBe(0);
    });

    test(`and the picture is still there: ${name}`, () => {
      if (type === "hnoise") {
        // It moves pieces of the picture, and takes nothing away.
        expect(differing(atZero, original, ROUNDING)).toBeGreaterThan(1000);
        expect(transparentPixels(original, 20).filter((i) => atZero.pixels[i * 4 + 3]! > 0)).toEqual([]);
      } else if (isSize) {
        expect(differing(atZero, original, 0)).toBe(0);
      } else {
        // Of a gradient from black to white, what is between them goes to one or the other.
        const { width } = atZero;
        expect([0, 1, 2].map((i) => atZero.pixels[20 * width * 4 + i]!)).toEqual([0, 0, 0]);
        expect(
          [0, 1, 2].map((i) => atZero.pixels[(20 * width + width - 1) * 4 + i]!),
        ).toEqual([255, 255, 255]);
      }
    });
  }
});

describe("hnoise", () => {
  test("moves whole pixels, and mixes none", () => {
    const coloursOf = (name: string) => {
      const { pixels } = draw(name);
      return new Set(Array.from({ length: pixels.length / 4 }, (_, i) => pixels.slice(i * 4, i * 4 + 4).join()));
    };
    const own = coloursOf("pixels in turn");
    expect([...coloursOf("hnoise of pixels in turn")].filter((colour) => !own.has(colour))).toEqual([]);
    expect(differing(draw("pixels in turn"), draw("hnoise of pixels in turn"), 0)).toBeGreaterThan(5000);
  });
});

describe("rgblend", () => {
  const own = BLENDED.map((colour) => [...colour]);

  for (const [mode, expected] of Object.entries(BLENDS)) {
    test(`${mode} is as worked out by hand`, () => {
      isColoured(`rgblend, ${mode}`, expected);
    });

    test(`${mode} on a half transparent picture keeps its alpha`, () => {
      isColoured(`rgblend, ${mode}, half transparent`, expected, 128);
    });

    test(`${mode} is half as strong with a half transparent layer`, () => {
      const share = 128 / 255;
      isColoured(
        `rgblend, ${mode}, with a half transparent layer`,
        expected.map((colour, side) =>
          colour.map(
            (value, channel) =>
              value * share + own[side]![channel]! * (1 - share),
          ),
        ),
      );
    });

    test(`${mode} changes nothing with a transparent layer`, () => {
      isColoured(`rgblend, ${mode}, with a transparent layer`, own);
    });
  }

  test("each channel has a mode of its own", () => {
    isColoured(
      "rgblend, a mode for each",
      [0, 1].map((side) => [
        BLENDS.add![side]![0]!,
        BLENDS.multiply![side]![1]!,
        BLENDS.difference![side]![2]!,
      ]),
    );
  });

  ["red", "green", "blue"].forEach((name, blended) => {
    test(`only ${name} changes when the others are dry`, () => {
      isColoured(
        `rgblend, only ${name}`,
        own.map((colour, side) =>
          colour.map((value, channel) =>
            channel === blended ? BLENDS.multiply![side]![channel]! : value,
          ),
        ),
      );
    });
  });

  test("a mode that it doesn't know is normal", () => {
    isColoured("rgblend, a mode that it doesn't know", BLENDS.normal!);
  });

  for (const without of [
    "without another layer",
    "whose other layer is removed",
    "whose choice of a layer is undone",
    "whose layer is changed to none",
    "on the scene whose choice of a layer is undone",
  ]) {
    test(`${without} it changes nothing`, () => {
      expect(differing(original, draw(`rgblend ${without}`), 0)).toBe(0);
    });
  }

  test("reads the other layer without its shaders, as the masks do", () => {
    expect(
      differing(
        draw("rgblend"),
        draw("rgblend with a layer that has a shader"),
        0,
      ),
    ).toBe(0);
  });
});

describe("palette_recolour", () => {
  /** The picture has the greys in its first rows, and below them every hue. */
  const pixelsOf = (only: string, palette: string) => {
    const { pixels } = draw(`palette_recolour, ${palette}, ${only}`);
    return Array.from({ length: pixels.length / 4 }, (_, i) => [...pixels.slice(i * 4, i * 4 + 3)]);
  };
  const colourful = ([red, green, blue]: number[]) =>
    Math.max(red!, green!, blue!) - Math.min(red!, green!, blue!);
  const hex = (colour: number[]) => `#${colour.map((value) => value.toString(16).padStart(2, "0")).join("")}`;

  for (const only of ["hue", "saturation", "whole"]) {
    test(`a palette of greys gives only greys: ${only}`, () => {
      expect(Math.max(...pixelsOf(only, "greys").map(colourful))).toBeLessThanOrEqual(1);
    });
  }

  for (const [kind, palette] of Object.entries(PALETTES)) {
    test(`without an option it gives the colours of the palette and no others: ${kind}`, () => {
      const found = new Set(pixelsOf("whole", kind).map(hex));
      expect([...found].sort()).toEqual(Object.values(palette).sort());
    });
  }

  test("greys stay grey beside a palette of both", () => {
    for (const only of ["hue", "saturation", "whole"]) {
      const greys = pixelsOf(only, "both").slice(0, 300 * 39);
      expect(Math.max(...greys.map(colourful))).toBeLessThanOrEqual(1);
    }
  });

  test("strong colours near a colour of the palette get that one, and those far from all a grey", () => {
    const pixels = pixelsOf("whole", "both");
    // Row 119 has every hue, with nearly no white in it.
    const at = (degrees: number) => hex(pixels[119 * 300 + Math.round((degrees / 360) * 300)]!);
    expect(at(10)).toBe("#ff0000");
    expect(at(230)).toBe("#0000ff");
    expect(at(120)).toBe("#ffffff");
  });
});

describe("dual_recolour", () => {
  /** The greys from black to white, one for each column. */
  const greys = (name: string) => {
    const { width, pixels } = draw(name);
    return Array.from({ length: width }, (_, x) => [
      ...pixels.slice((20 * width + x) * 4, (20 * width + x) * 4 + 3),
    ]);
  };
  const FIRST = [91, 15, 255];
  const SECOND = [255, 214, 15];

  for (const name in RECOLOURS) {
    for (const pair of [1, 2]) {
      test(`pair ${pair} does exactly what Recolour does: ${name}`, () => {
        for (const kind of [name, `${name}, half transparent`]) {
          const recolour = draw(`recolour, ${kind}`);
          expect(differing(recolour, draw(`dual_recolour, pair ${pair}, ${kind}`), 0)).toBe(0);
        }
      });
    }
  }

  test("two colours change places", () => {
    expect(
      differing(draw("blue and red"), draw("dual_recolour, red and blue change places"), 0),
    ).toBe(0);
    expect(differing(draw("red and blue"), draw("blue and red"), 0)).toBe(60_000);
  });

  test("where both match, the nearer one wins", () => {
    greys("dual_recolour, both match everything").forEach((colour, x) => {
      expect(colour).toEqual(x < 150 ? FIRST : SECOND);
    });
  });

  test("where both are equally near, the first one wins", () => {
    for (const colour of greys("dual_recolour, twice the same")) {
      expect(colour).toEqual(FIRST);
    }
  });

  test("softness fades into the original on both sides of the threshold", () => {
    greys("dual_recolour, one soft pair").forEach(([red, green], x) => {
      const grey = x / 299;
      const t = Math.min(Math.max((grey - 0.25) / 0.5, 0), 1);
      const matches = 1 - t * t * (3 - 2 * t);
      expect(Math.abs(red! - 255 * (matches + grey * (1 - matches)))).toBeLessThanOrEqual(ROUNDING);
      expect(Math.abs(green! - 255 * grey * (1 - matches))).toBeLessThanOrEqual(ROUNDING);
    });
  });

  test("with softness, there is no seam where the pairs meet", () => {
    const all = greys("dual_recolour, both match everything, softly");
    expect(all[0]).toEqual(FIRST);
    expect(all.at(-1)).toEqual(SECOND);
    all.slice(1).forEach((colour, x) => {
      colour.forEach((value, channel) => {
        expect(Math.abs(value - all[x]![channel]!)).toBeLessThanOrEqual(8);
      });
    });
  });
});

describe("kaleidoscope", () => {
  const { width, height } = original;

  /** Between the four pixels around a place. */
  const between = (picture: Picture, x: number, y: number, channel: number): number => {
    const column = Math.max(0, Math.min(width - 2, Math.floor(x - 0.5)));
    const row = Math.max(0, Math.min(height - 2, Math.floor(y - 0.5)));
    const [right, down] = [x - 0.5 - column, y - 0.5 - row];
    const at = (x: number, y: number) =>
      picture.pixels[(y * width + x) * 4 + channel]!;
    return (
      (at(column, row) * (1 - right) + at(column + 1, row) * right) * (1 - down) +
      (at(column, row + 1) * (1 - right) + at(column + 1, row + 1) * right) * down
    );
  };

  /** Counts the places that aren't like the one that `other` gives for them, if that is in the scene. */
  const unlike = (
    a: Picture,
    b: Picture,
    other: (x: number, y: number) => [x: number, y: number] | undefined,
    tolerance: number,
  ): { compared: number; differ: number } => {
    let compared = 0;
    let differ = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const place = other(x + 0.5, y + 0.5);
        if (!place) continue;
        const [toX, toY] = place;
        if (toX < 1 || toY < 1 || toX > width - 1 || toY > height - 1) continue;
        compared++;
        differ += Number(
          [0, 1, 2, 3].some(
            (channel) =>
              Math.abs(
                a.pixels[(y * width + x) * 4 + channel]! - between(b, toX, toY, channel),
              ) > tolerance,
          ),
        );
      }
    }
    return { compared, differ };
  };

  for (const [name, { segments, angle, zoom, panX, panY }] of Object.entries(
    KALEIDOSCOPES,
  )) {
    const [centreX, centreY] = [panX * width, panY * height];
    const wedge = Math.PI / segments;
    /** Clockwise from straight up. */
    const turnOf = (x: number, y: number) => Math.atan2(x - centreX, centreY - y);
    const placeAt = (turn: number, far: number): [number, number] => [
      centreX + far * Math.sin(turn),
      centreY - far * Math.cos(turn),
    ];
    const farOf = (x: number, y: number) => Math.hypot(x - centreX, y - centreY);

    test(`is the same when it is turned by a segment, or mirrored at a wedge: ${name}`, () => {
      const drawn = draw(`kaleidoscope ${name}`);
      const turned = unlike(
        drawn,
        drawn,
        (x, y) => placeAt(turnOf(x, y) + 2 * wedge, farOf(x, y)),
        5,
      );
      expect(turned.compared).toBeGreaterThan(10000);
      expect(turned.differ).toBe(0);
      for (const line of [0, 1, segments]) {
        const mirrored = unlike(
          drawn,
          drawn,
          (x, y) => placeAt(2 * line * wedge - turnOf(x, y), farOf(x, y)),
          5,
        );
        expect(mirrored.compared).toBeGreaterThan(10000);
        expect(mirrored.differ).toBe(0);
      }
    });

    test(`has no seam, and nothing is missing: ${name}`, () => {
      const { pixels } = draw(`kaleidoscope ${name}`);
      // Colours change by 1.3 per pixel at the most, where the picture isn't smaller.
      const most = 2 + 2 / zoom;
      let jumps = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          jumps += Number(pixels[i + 3] !== 255 || Math.abs(pixels[i + 2]! - 128) > 1);
          for (const channel of [0, 1]) {
            const value = pixels[i + channel]!;
            if (x > 0) jumps += Number(Math.abs(value - pixels[i - 4 + channel]!) > most);
            if (y > 0) {
              jumps += Number(Math.abs(value - pixels[i - 4 * width + channel]!) > most);
            }
          }
        }
      }
      expect(jumps).toBe(0);
    });

    test(`takes what is right of straight up, turned and enlarged as it says: ${name}`, () => {
      const { compared, differ } = unlike(
        draw(`kaleidoscope ${name}`),
        draw("places"),
        (x, y) => {
          const turn = turnOf(x, y);
          return turn >= 0 && turn <= wedge
            ? placeAt(turn + (angle * Math.PI) / 180, farOf(x, y) / zoom)
            : undefined;
        },
        ROUNDING + 1,
      );
      expect(compared).toBeGreaterThan(400);
      expect(differ).toBe(0);
    });
  }

  for (const name in FLAT_LAYERS) {
    test(`leaves one colour as it is, up to every edge: ${name}`, () => {
      expect(
        differing(
          draw(`one colour, ${name}`),
          draw(`kaleidoscope of one colour, ${name}`),
          ROUNDING,
        ),
      ).toBe(0);
    });
  }

  /** The layer in the middle is from 75 to 225, and from 50 to 150. */
  const differingWhenMoved = (moved: Picture, right: number, down: number): number => {
    const whole = draw("kaleidoscope, whole");
    let count = 0;
    for (let y = 50; y < 150; y++) {
      for (let x = 75; x < 225; x++) {
        const [toX, toY] = [x + right, y + down];
        if (toX < 0 || toY < 0 || toX >= width || toY >= height) continue;
        const from = (y * width + x) * 4;
        const to = (toY * width + toX) * 4;
        count += Number(
          [0, 1, 2, 3].some(
            (channel) =>
              Math.abs(whole.pixels[from + channel]! - moved.pixels[to + channel]!) >
              ROUNDING,
          ),
        );
      }
    }
    return count;
  };

  for (const [name, right, down] of [
    ["half outside", -115, -90],
    ["half outside on the other side", 115, 90],
    ["half outside, after other shaders", -115, -90],
    ["after room", 0, 0],
  ] as const) {
    test(`shows the same pattern on a layer: ${name}`, () => {
      expect(differingWhenMoved(draw(`kaleidoscope, ${name}`), right, down)).toBe(0);
    });
  }

  test("leaves the stroke around its layer", () => {
    expect(
      differing(
        draw("one colour with a stroke"),
        draw("kaleidoscope, after a stroke"),
        ROUNDING,
      ),
    ).toBe(0);
  });

  test("fills the scene, and transparent stays transparent", () => {
    // The layer is from 151 to 211 and from 30 to 70, and its mirror images are on the other sides of the middle.
    const drawn = draw("kaleidoscope on the scene, small layer");
    let wrong = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const [fromX, fromY] = [Math.abs(x + 0.5 - 150), Math.abs(y + 0.5 - 100)];
        const isLayer = fromX > 1 && fromX < 61 && fromY > 30 && fromY < 70;
        const alpha = isLayer ? 255 : 0;
        wrong += Number(Math.abs(alphaAt(drawn, x, y) - alpha) > 2 * ROUNDING);
      }
    }
    expect(wrong).toBe(0);
  });

  test("averages what gets smaller than a pixel", () => {
    const { pixels } = draw("kaleidoscope of pixels in turn, further away");
    expect(pixels.filter((value, i) => i % 4 === 0 && (value < 80 || value > 176)).length).toBe(0);
  });

  test("shows on the screen as it is exported, turned and with its centre elsewhere", () => {
    const exported = draw("kaleidoscope-moved");
    const onBlack = Uint8Array.from(exported.pixels, (value, i) =>
      i % 4 === 3 ? 255 : value,
    );
    expect(
      differing(
        { ...exported, pixels: onBlack },
        drawings["kaleidoscope-moved"]!.screen,
        COLOUR_TOLERANCE,
      ),
    ).toBeLessThanOrEqual(SCREEN_TOLERANCE);
  });
});

describe("shaders that read another layer", () => {
  for (const type of READ_ANOTHER_LAYER) {
    test(`${type} is in place when its file is opened`, () => {
      expect(
        differing(draw(type), draw(`${type}, opened`), ROUNDING),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    });

    const SAME = {
      "whose layers move": "of moved layers",
      "whose other layer moves": "of a moved other layer",
      "whose other layer gets its picture later": "of moved layers",
      "whose other layer is removed": "without another layer",
      "whose choice of a layer is undone": "without another layer",
      "whose layer is changed to none": "without another layer",
      "on the scene whose choice of a layer is undone": "without another layer",
    };
    for (const [changed, expected] of Object.entries(SAME)) {
      test(`${type} ${changed} is as if it had been so from the start`, () => {
        expect(
          differing(
            draw(`${type} ${expected}`),
            draw(`${type} ${changed}`),
            ROUNDING,
          ),
        ).toBe(0);
      });
    }

    test(`${type} without another layer doesn't show the one it had`, () => {
      expect(
        differing(
          draw(`${type} on a layer`),
          draw(`${type} without another layer`),
          ROUNDING,
        ),
      ).toBeGreaterThan(1000);
    });

    test(`${type} follows the other layer`, () => {
      expect(
        differing(
          draw(`${type} on a layer`),
          draw(`${type} of a moved other layer`),
          ROUNDING,
        ),
      ).toBeGreaterThan(1000);
    });
  }

  test("a mask stays in place under a layer with a shader", () => {
    const alone = draw("mask_from");
    const under = draw("mask_from under a layer with a shader");
    let moved = 0;
    // The other layer covers only the lower right corner.
    for (let y = 0; y < 120; y++) {
      for (let x = 0; x < alone.width; x++) {
        moved += Number(
          Math.abs(alphaAt(alone, x, y) - alphaAt(under, x, y)) > ROUNDING,
        );
      }
    }
    expect(moved).toBeLessThanOrEqual(PIXEL_TOLERANCE);
  });

  for (const type of READ_ANOTHER_LAYER) {
    for (const off of ["at dry/wet 0", "switched off"]) {
      test(`${type} a smaller layer gives the original back ${off}`, () => {
        const own = type === "mask_to" ? draw("mask picture") : original;
        expect(
          differing(own, draw(`${type} a smaller layer, ${off}`), ROUNDING),
        ).toBe(0);
      });
    }
  }

  test("a mask keeps what is half transparent", () => {
    expect(
      differing(original, draw("mask_from that hides nothing"), ROUNDING),
    ).toBe(0);
  });
});

describe("backgrounds", () => {
  const RED = [192, 64, 128, 255];
  const BLUE = [64, 128, 192, 255];

  test("make no texture for another colour, share the white one, and free their own", () => {
    expect(backgrounds).toEqual({
      one: { textures: 0, colour: RED },
      "another colour": { textures: 0, colour: BLUE },
      "a signal changes the colour": { textures: 0, colour: [0, 0, 0, 255] },
      "without the signal": { textures: 0, colour: BLUE },
      "a second one over it": { textures: 0, colour: [64, 192, 128, 255] },
      "that removed": { textures: 0, colour: BLUE },
      "hidden and shown again": { textures: 0, colour: BLUE },
      "another viewer closed, with all its textures": { textures: 0, colour: BLUE },
      "a larger scene": { textures: 0, colour: BLUE },
      "the scene as it was": { textures: 0, colour: BLUE },
      "all removed": { textures: 0, colour: [0, 0, 0, 0] },
      "a see-through one": { textures: 1, colour: [96, 32, 64, 128] },
      "another see-through colour": { textures: 1, colour: [16, 32, 48, 64] },
      "a second see-through one": { textures: 2, colour: [40, 112, 88, 160] },
      "the first see-through one removed": { textures: 1, colour: [32, 96, 64, 128] },
      "all see-through ones removed": { textures: 0, colour: [0, 0, 0, 0] },
    });
  });

  test("a see-through one fades trails to the colour that 8 bits hold", () => {
    const [red, green, blue] = [10, 3, 7].map((steps) => (steps * 255) / 13);
    isNear(pixelAt(faded, 150, 100), [red!, green!, blue!, 255]);
  });

  test("give their colour to a shader that reads them", () => {
    isNear(colourAt("rgblend with a background", 150, 100), RED);
    isNear(
      colourAt("rgblend with a half transparent background", 150, 100),
      [160, 96, 128, 255],
    );
    isNear(
      colourAt("rgblend with a background that is removed", 150, 100),
      [128, 128, 128, 255],
    );
    isNear(colourAt("mask_to a background", 150, 100), RED);
    isNear(colourAt("mask_from a dark background", 150, 100), [128, 128, 128, 255]);
    expect(colourAt("mask_from a light background", 150, 100)[3]).toBe(0);
  });
});

describe("a file that is opened over what is open", () => {
  test("follows its modulators", () => {
    expect(
      differing(draw("file"), draw("file, then changed"), ROUNDING),
    ).toBeGreaterThan(1000);
  });

  for (const over of [
    "over another",
    "over another with the same ids",
    "over itself before it was changed",
    "over itself",
  ]) {
    test(`${over} looks as it does on its own`, () => {
      expect(
        differing(draw("file"), draw(`file ${over}`), ROUNDING),
      ).toBe(0);
    });

    test(`${over} is not changed itself`, () => {
      expect(drawings[`file ${over}`]!.kept).toBe(true);
    });
  }

  test("shows what is changed in it from then on", () => {
    expect(
      differing(
        draw("file, then changed"),
        draw("file over itself before it was changed, then changed"),
        ROUNDING,
      ),
    ).toBe(0);
  });
});

describe("a picture that is there too late", () => {
  const SAME = {
    "another picture before the first one is there": "original",
    "another picture before the GIF is there": "original",
    "no picture before the first one is there": "no picture",
    "a removed layer before its picture is there": "original",
  };
  for (const [late, expected] of Object.entries(SAME)) {
    test(`isn't shown, and not kept: ${late}`, () => {
      expect(differing(draw(expected), draw(late), ROUNDING)).toBe(0);
      expect(drawings[late]!.stillLoaded).toEqual([]);
    });
  }

  test("stays where another layer has it too", () => {
    const late =
      "another picture before one is there that the next layer has too";
    expect(differing(draw("two layers"), draw(late), ROUNDING)).toBe(0);
  });
});

describe("only the videos that are shown are loaded, and play", () => {
  const SHOWN = {
    "two layers": 2,
    "one replaced": 1,
    "that undone": 2,
    "replaced and undone at once": 2,
    "one removed": 1,
    "that undone too": 2,
    "removed and undone at once": 2,
    "the same file opened again": 2,
    "another file": 0,
  };
  for (const [step, count] of Object.entries(SHOWN)) {
    test(step, () => {
      expect(videos[step]).toEqual({
        loaded: count,
        playing: count,
        shown: count,
      });
    });
  }
});

describe("a layer shows the chosen camera, and leaves the choice as it is", () => {
  const REFUSED =
    "[CameraLayer] Failed to initialize camera NotAllowedError: Refused";
  type Seen = Partial<(typeof cameras)[string]>;
  // "any" is for the browser to choose, and it chooses the first one here.
  const SEEN: Record<string, Seen> = {
    "another one while the first starts": {
      asked: ["first", "second"],
      running: ["second"],
      saved: "second",
    },
    "a layer that is removed while it starts": { asked: ["third"] },
    "no choice": { asked: ["any"], running: ["first"], saved: "" },
    "the one that runs already": { running: ["first"], saved: "first" },
    "another one": { asked: ["second"], running: ["second"], saved: "second" },
    "no choice again": { asked: ["any"], running: ["first"], saved: "" },
    "the word default": {
      asked: ["any"],
      running: ["first"],
      saved: "default",
    },
    "one that isn't connected": {
      asked: ["fourth", "any"],
      running: ["first"],
      saved: "fourth",
    },
    "another one is unplugged": { running: ["first"], saved: "fourth" },
    "it is connected later": {
      asked: ["fourth"],
      running: ["fourth"],
      saved: "fourth",
    },
    "access is refused": {
      asked: ["first"],
      saved: "first",
      errors: [REFUSED],
    },
    "access is refused, and another is connected": { saved: "first" },
    "access is refused to another one": {
      asked: ["second"],
      saved: "second",
      errors: [REFUSED],
    },
  };
  const NOTHING = { asked: [], running: [], saved: undefined, errors: [] };
  for (const [step, seen] of Object.entries(SEEN)) {
    test(step, () => {
      expect(cameras[step]!).toEqual({ ...NOTHING, ...seen });
    });
  }
});

describe("the anchor of a layer", () => {
  /** Every quarter is where it should be, and nowhere is there more of the picture. */
  const showsQuarters = (picture: Picture, name: string, tolerance: number) => {
    const [{ scale = 1, fillCanvas }, quarters] = ANCHORS[name]!;
    const seen = Object.entries(quarters).map(([quarter, [x, y]]) => {
      const i = (Math.floor(y) * picture.width + Math.floor(x)) * 4;
      const wanted = [...QUARTERS[quarter as keyof typeof QUARTERS], 255];
      const isThere = wanted.every(
        (value, c) => Math.abs(picture.pixels[i + c]! - value) <= tolerance,
      );
      return isThere ? quarter : [quarter, ...picture.pixels.slice(i, i + 4)];
    });
    expect(seen).toEqual(Object.keys(quarters));
    const size = fillCanvas ? 60_000 : 60_000 * Number(scale) ** 2;
    const covered = picture.pixels.filter((alpha, i) => i % 4 === 3 && alpha > 127);
    expect(covered.length).toBe(Math.round(size));
  };

  for (const name in ANCHORS) {
    test(`is ${name}`, () => {
      showsQuarters(draw(`anchor: ${name}`), name, 0);
    });
  }

  // The camera has a picture of 300 x 200, and these two are for a narrow one. Video changes the colours a little.
  Object.keys(ANCHORS).forEach((name, i) => {
    if (name.endsWith("filling the scene")) return;
    test(`is the same for a camera: ${name}`, () => {
      showsQuarters(placedCameras[i]!, name, 40);
    });
  });

  test("follows signals, as the angle does", () => {
    expect(
      differing(draw("anchor: a corner, turned"), draw("anchor: driven by signals"), ROUNDING),
    ).toBe(0);
  });

  for (const name of PLACED_SHADERS) {
    test(`changes nothing for a layer that stays in place: ${name.trim()}`, () => {
      const [middle, corner] = [draw(`${name}, by its middle`), draw(`${name}, by a corner`)];
      expect(differing(middle, corner, ROUNDING)).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    });
  }
});

describe("the order of the layers", () => {
  test("the upper one covers the lower one", () => {
    const { width, pixels } = draw("two layers");
    const middle = (100 * width + 150) * 4;
    expect([...pixels.slice(middle, middle + 4)]).toEqual([200, 60, 120, 255]);
  });

  for (const loaded of [
    "opened, the lower one loading last",
    "the lower one getting its picture later",
    "the lower one getting another picture",
    "the lower one removed and brought back",
  ]) {
    test(`stays the same with ${loaded}`, () => {
      expect(
        differing(draw("two layers"), draw(`two layers, ${loaded}`), ROUNDING),
      ).toBe(0);
    });
  }
});

describe("layers smaller than the scene", () => {
  for (const type of Object.keys(KEEP_ONE_COLOUR)) {
    test(`${type} leaves one colour as it is, up to every edge`, () => {
      const [one, half] = [
        draw("one colour, small"),
        draw("half transparent colour, small"),
      ];
      expect(differing(one, draw(`${type} of one colour`), ROUNDING)).toBe(0);
      expect(
        differing(one, draw(`${type} of one colour, on the scene`), ROUNDING),
      ).toBe(0);
      expect(
        differing(half, draw(`${type} of a half transparent colour`), ROUNDING),
      ).toBe(0);
    });
  }

  for (const type of ["bayer_dithering", "primary_dithering"]) {
    test(`${type} fills the blocks at every edge`, () => {
      const drawn = draw(`${type} of one colour`);
      const one = draw("one colour, small");
      let differ = 0;
      for (let i = 3; i < one.pixels.length; i += 4) {
        differ += Number(one.pixels[i] !== drawn.pixels[i]);
      }
      expect(differ).toBe(0);
    });
  }

  for (const [name, [, sides]] of Object.entries(STROKES)) {
    test(`Outer Stroke is as thick as it says, on every side: ${name}`, () => {
      const drawn = draw(`stroke of ${name}`);
      const opaqueIn = (x: number, y: number, width: number, height: number) => {
        let count = 0;
        for (let row = y; row < y + height; row++) {
          for (let column = x; column < x + width; column++) {
            count += Number(alphaAt(drawn, column, row) > 127);
          }
        }
        return count;
      };
      const { left, top, right, bottom } = sides;
      const { width, height } = drawn;
      expect({
        left: opaqueIn(0, 100, left, 1),
        right: opaqueIn(right, 100, width - right, 1),
        top: opaqueIn(150, 0, 1, top),
        bottom: opaqueIn(150, bottom, 1, height - bottom),
      }).toEqual({ left: 12, right: 12, top: 12, bottom: 12 });
    });
  }
});

describe("an Outer Stroke in the same list changes nothing about the others", () => {
  for (const type of AVAILABLE_SHADERS) {
    for (const on of ["layer", "scene"]) {
      test(`${type} on the ${on}`, () => {
        const name = `${type}, small, on the ${on}`;
        expect(
          differing(draw(name), draw(`${name}, then room`), COLOUR_TOLERANCE),
        ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      });
    }

    test(`${type} on a layer that goes beyond the scene`, () => {
      const name = `${type}, beyond the scene`;
      expect(
        differing(draw(name), draw(`${name}, then room`), COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    });
  }
});

describe("a grid stays in place", () => {
  /** Of a layer at half size in the middle, without what is so near an edge that it reads what is beyond it. */
  const INSIDE: [number, number, number, number] = [95, 70, 205, 130];

  /** The pixels of `b` that are `x` to the right and `y` below those of `a`, within a part of `a`. */
  const differingWithin = (
    a: Picture,
    b: Picture,
    [left, top, right, bottom]: [number, number, number, number],
    x = 0,
    y = 0,
  ): number => {
    let count = 0;
    for (let row = top; row < bottom; row++) {
      for (let column = left; column < right; column++) {
        const i = (row * a.width + column) * 4;
        const j = ((row + y) * b.width + column + x) * 4;
        count += Number(
          [0, 1, 2, 3].some(
            (channel) =>
              Math.abs(a.pixels[i + channel]! - b.pixels[j + channel]!) >
              ROUNDING,
          ),
        );
      }
    }
    return count;
  };

  for (const type in GRIDS) {
    test(`on a layer, also when part of it is outside: ${type}`, () => {
      // The whole one is from 75 to 225, and from 50 to 150. The other one is 115 to the left and 90 above, and what is
      // read around a pixel can't come from outside.
      const count = differingWithin(
        draw(`${type}, whole`),
        draw(`${type}, half outside`),
        [135, 110, 225, 150],
        -115,
        -90,
      );
      expect(count).toBe(0);
    });

    test(`on the scene, whatever layers it has: ${type}`, () => {
      const count = differingWithin(
        draw(`${type} on the scene, small layer`),
        draw(`${type} on the scene, large layer`),
        INSIDE,
      );
      expect(count).toBe(0);
    });

    test(`after an Outer Stroke: ${type}`, () => {
      const count = differingWithin(
        draw(`${type}, whole`),
        draw(`${type}, after room`),
        INSIDE,
      );
      expect(count).toBe(0);
    });
  }
});

describe("noise is even, whatever it begins with", () => {
  const SIZE = 50;

  /**
   * How much the noise at a pixel says about that at another one, up to 2 pixels away: 0 for nothing, 1 for everything.
   * It is the most that is found in any square of the first `rows`, as rings are only in some places.
   */
  const alike = (noisy: Picture, plain: Picture, rows: number): number => {
    let most = 0;
    for (let top = 0; top < rows; top += SIZE) {
      for (let left = 0; left < noisy.width; left += SIZE) {
        const at = (x: number, y: number) => {
          const i = ((top + y) * noisy.width + left + x) * 4;
          return noisy.pixels[i]! - plain.pixels[i]!;
        };
        let sum = 0;
        let squares = 0;
        for (let y = 0; y < SIZE; y++) {
          for (let x = 0; x < SIZE; x++) {
            sum += at(x, y);
            squares += at(x, y) ** 2;
          }
        }
        const average = sum / SIZE ** 2;
        const spread = squares / SIZE ** 2 - average ** 2;
        // The same everywhere is no noise at all.
        if (spread === 0) return 1;
        for (let dy = 1; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            let together = 0;
            let count = 0;
            for (let y = 0; y < SIZE - dy; y++) {
              for (let x = Math.max(0, -dx); x < SIZE - Math.max(0, dx); x++) {
                together +=
                  (at(x, y) - average) * (at(x + dx, y + dy) - average);
                count++;
              }
            }
            most = Math.max(most, Math.abs(together / count / spread));
          }
        }
      }
    }
    return most;
  };

  for (const seed of SEEDS) {
    for (const [type, plain, rows] of [
      ["montecarlo", "one colour everywhere", 200],
      // Below these are its discs.
      ["scramble", "mask picture", 50],
      ["hnoise", "one colour everywhere", 200],
    ] as const) {
      test(`${type} has no rings: ${seed}`, () => {
        expect(
          alike(draw(`${type} that begins with ${seed}`), draw(plain), rows),
        ).toBeLessThan(0.15);
      });
    }

    test(`montecarlo takes as many pixels as it should: ${seed}`, () => {
      for (const [name, strength] of [
        ["montecarlo", 0.5],
        ["little montecarlo", 0.1],
      ] as const) {
        const { width, height, pixels } = draw(`${name} that begins with ${seed}`);
        const taken = pixels.filter((value, i) => i % 4 === 3 && value === 0);
        expect(
          Math.abs(taken.length / width / height - strength),
        ).toBeLessThan(0.01);
      }
    });
  }
});

describe("lines and blocks line up", () => {
  for (const type in LINES) {
    for (const blocks of ["bayer_dithering", "primary_dithering", "pixelate"]) {
      test(`${type} cuts no block of ${blocks}`, () => {
        const { width, pixels } = draw(`${type} on ${blocks}`);
        // The layer is from 30 to 270, and from 20 to 180.
        let cut = 0;
        for (let y = 20; y < 180; y++) {
          for (let x = 30; x < 270; x++) {
            const i = (y * width + x) * 4;
            const first =
              ((y - (y % 4)) * width + x - ((x - 30) % 4)) * 4;
            cut += Number(
              [0, 1, 2, 3].some(
                (channel) => pixels[i + channel] !== pixels[first + channel],
              ),
            );
          }
        }
        expect(cut).toBe(0);
      });
    }
  }

  test("a line begins where the layer does", () => {
    for (const [name, length, start] of [
      ["hlines", 100, 50],
      ["vlines", 150, 75],
    ] as const) {
      const drawn = draw(`${name} of 8 and 4`);
      const seen = Array.from(
        { length },
        (_, i) =>
          (name === "hlines"
            ? alphaAt(drawn, 150, start + i)
            : alphaAt(drawn, start + i, 100)) > 0,
      );
      expect(seen).toEqual(seen.map((_, i) => i % 8 < 4));
    }
  });

  test("crosses that touch each other are the lines of HLines and VLines", () => {
    const [across, down] = [draw("hlines of 8 and 4"), draw("vlines of 8 and 4")];
    const both = {
      ...across,
      pixels: across.pixels.map((value, i) => Math.max(value, down.pixels[i]!)),
    };
    expect(differing(both, draw("crosses that touch each other"), 0)).toBe(0);
  });
});

describe("outer_stroke", () => {
  const { width, height } = original;
  const THRESHOLD = 0.5;

  /** How far each pixel is from the edge of the shapes, looking at every pixel at the edge. */
  const distances = (() => {
    const shapes = draw("shapes");
    const at = (x: number, y: number) =>
      alphaAt(shapes, Math.max(0, Math.min(width - 1, x)), Math.max(0, Math.min(height - 1, y))) / 255;
    const edge: [x: number, y: number, beyond: number][] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const alpha = at(x, y);
        if (alpha < THRESHOLD) continue;
        const [across, down] = [
          Math.min(at(x - 1, y), at(x + 1, y)),
          Math.min(at(x, y - 1), at(x, y + 1)),
        ].map((least) =>
          least < THRESHOLD ? (alpha - THRESHOLD) / (alpha - least) : Infinity,
        ) as [number, number];
        if (Math.min(across, down) === Infinity) continue;
        edge.push([x, y, 1 / Math.hypot(1 / across, 1 / down)]);
      }
    }
    return Array.from({ length: width * height }, (_, i) =>
      edge.reduce(
        (nearest, [x, y, beyond]) =>
          Math.min(nearest, Math.hypot(x - (i % width), y - Math.floor(i / width)) - beyond),
        Infinity,
      ),
    );
  })();

  for (const [thickness, softness] of AROUND_SHAPES) {
    const name = `stroke of ${thickness}, softness ${softness}`;
    test(`goes evenly around everything, as worked out by hand: ${name}`, () => {
      const shapes = draw("shapes");
      const drawn = draw(name);
      const fade = Math.max(1, thickness * softness);
      const end = thickness + (fade - thickness * softness) / 2;
      let worst = 0;
      distances.forEach((distance, i) => {
        if (shapes.pixels[i * 4 + 3] !== 0) return;
        const rest = Math.max(0, Math.min(1, (end - distance) / fade));
        const smooth = rest * rest * (3 - 2 * rest);
        const alpha = rest + (smooth - rest) * Math.min(fade - 1, 1);
        worst = Math.max(worst, Math.abs(255 * alpha - drawn.pixels[i * 4 + 3]!));
      });
      // Of 255. What finds the edge from far away can miss the nearest pixel by a hair.
      expect(worst).toBeLessThan(16);
    });

    test(`is the same on the layer as on the scene: ${name}`, () => {
      expect(differing(draw(name), draw(`${name}, on the scene`), ROUNDING)).toBe(0);
    });
  }

  test("leaves no gap at a smooth edge, and what is half transparent as it is", () => {
    const shapes = draw("shapes");
    const drawn = draw("stroke of 4, softness 0");
    // Across the lower edge of the wedge, which goes through pixels.
    for (let x = 60; x < 105; x++) {
      for (let y = 45; y < 45 + (x - 40) * 0.2 + 2; y++) {
        expect(alphaAt(drawn, x, y)).toBeGreaterThan(255 - 3);
      }
    }
    for (let x = 230; x < 270; x++) {
      expect(alphaAt(drawn, x, 120)).toBe(alphaAt(shapes, x, 120));
    }
  });

  test("changes nothing without a thickness", () => {
    expect(differing(draw("shapes"), draw("stroke without a thickness"), 0)).toBe(0);
  });

  test("of what is outside the scene reaches into it", () => {
    // Its layer ends 5 pixels before the scene begins.
    const drawn = draw("stroke of what is outside the scene");
    const alphas = Array.from({ length: 40 }, (_, x) => alphaAt(drawn, x, 100));
    expect(alphas).toEqual(alphas.map((_, x) => (x < 25 ? 255 : 0)));
  });
});

test("Outer Stroke gives a picture that covers the scene no edge to blur", () => {
  expect(
    differing(
      draw("one colour everywhere"),
      draw("blur of one colour everywhere"),
      ROUNDING,
    ),
  ).toBe(0);
});

describe("blur", () => {
  const COLOUR = [200, 60, 120];
  /** Where the pixels of a smaller picture begin makes so small a difference, of 255. */
  const GRID = 5;

  /** The alpha from the middle of the small layer to the edge of the scene, on each side. */
  const sidesOf = (name: string) => {
    const picture = draw(name);
    const along = (x: number, y: number, stepX: number, stepY: number, count: number) =>
      Array.from({ length: count }, (_, i) => alphaAt(picture, x + i * stepX, y + i * stepY));
    return {
      left: along(149, 100, -1, 0, 150),
      right: along(150, 100, 1, 0, 150),
      // As many pixels up to the edge of the layer, which is 25 closer there.
      up: along(150, 99, 0, -1, 100),
      down: along(150, 100, 0, 1, 100),
    };
  };

  for (const radius of BLUR_RADII) {
    const name = `blur of radius ${radius}`;

    test(`goes past the edges, smoothly and as far on all sides: ${radius}`, () => {
      const { left, right, up, down } = sidesOf(name);
      for (const [side, other, edge] of [
        [left, right, 75],
        [up, down, 50],
      ] as const) {
        side.forEach((alpha, i) => {
          expect(Math.abs(alpha - other[i]!)).toBeLessThanOrEqual(GRID);
          expect(alpha).toBeLessThanOrEqual(side[i - 1] ?? 255);
        });
        // Halfway at the edge, and nothing is left where it ends.
        expect(Math.abs((side[edge - 1]! + side[edge]!) / 2 - side[0]! / 2)).toBeLessThan(6);
        expect(side[edge + Math.ceil(1.5 * radius) + 1] ?? 0).toBe(0);
      }
    });

    test(`is as strong as the radius says: ${radius}`, () => {
      // Those reach as far as the middle of the layer.
      if (radius > 25) return;
      // How much it falls from one pixel to the next is how much each distance counts.
      const { right } = sidesOf(name);
      let [sum, squares] = [0, 0];
      right.slice(1).forEach((alpha, i) => {
        const fall = right[i]! - alpha;
        sum += fall;
        squares += fall * (i + 1 - 75) ** 2;
      });
      expect(Math.sqrt(squares / sum) / (Math.hypot(1, 1.44 * radius) / 3)).toBeWithin(0.9, 1.1);
    });

    test(`has no dark fringe: ${radius}`, () => {
      const { pixels } = draw(name);
      let wrong = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const alpha = pixels[i + 3]!;
        COLOUR.forEach((value, channel) => {
          wrong += Number(Math.abs(pixels[i + channel]! - (value * alpha) / 255) > ROUNDING);
        });
      }
      expect(wrong).toBe(0);
    });

    test(`does the same on the scene: ${radius}`, () => {
      expect(differing(draw(name), draw(`${name}, on the scene`), GRID)).toBe(0);
    });

    test(`doesn't fade at the edges of the scene: ${radius}`, () => {
      expect(
        differing(
          draw("one colour everywhere"),
          draw(`${name} of one colour everywhere`),
          ROUNDING,
        ),
      ).toBe(0);
    });
  }

  test("changes nothing without a radius", () => {
    expect(differing(original, draw("blur of radius 0"), 0)).toBe(0);
  });

  test("is the same with a radius below 0", () => {
    expect(differing(draw("blur of radius 12"), draw("blur of radius -12"), 0)).toBe(0);
  });

  test("is half as opaque of what is half transparent", () => {
    const whole = draw("blur of radius 12");
    const half = {
      ...whole,
      pixels: whole.pixels.map((value) => Math.round((value * 128) / 255)),
    };
    expect(
      differing(half, draw("blur of radius 12, half transparent"), 2 * ROUNDING),
    ).toBe(0);
  });

  test("keeps the shape with ignoreAlpha, and blurs the colours in it", () => {
    expect(
      differing(draw("one colour, small"), draw("blur of the colours of one"), ROUNDING),
    ).toBe(0);
    const { pixels } = draw("blur-shape");
    const alphas = (all: Uint8Array) => all.filter((_, i) => i % 4 === 3);
    expect(alphas(pixels)).toEqual(alphas(original.pixels));
    expect(differing(original, draw("blur-shape"), 20)).toBeGreaterThan(5000);
  });

  for (const name of ["blur-large", "blur-shape"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
      expect(
        differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      addsNoLight(name);
    });
  }
});

describe("hsb_blur", () => {
  /** Of 255. The hue and the saturation are rounded each for itself. */
  const NEARLY = 3;

  // One colour everywhere stays the same one, so there is no dark or grey fringe either.
  for (const radius of BLUR_RADII) {
    for (const on of ["", ", on the scene", " of one colour everywhere"]) {
      test(`blurs one colour as Blur does: ${radius}${on}`, () => {
        const name = `blur of radius ${radius}${on}`;
        expect(differing(draw(name), draw(`hsb_${name}`), NEARLY)).toBe(0);
      });
    }
  }

  test("is the same with a radius below 0", () => {
    expect(differing(draw("hsb_blur of radius 12"), draw("hsb_blur of radius -12"), 0)).toBe(0);
  });

  for (const name of ["the lightness furthest", "only the lightness"]) {
    test(`keeps the colour wherever the shape goes: ${name}`, () => {
      expect(differing(draw("blur of radius 25"), draw(`hsb_blur, ${name}`), 2 * NEARLY)).toBe(0);
    });
  }

  for (const name of ["of all but the lightness", "of the colours of one"]) {
    test(`keeps the shape: ${name}`, () => {
      expect(differing(draw("one colour, small"), draw(`hsb_blur ${name}`), ROUNDING)).toBe(0);
    });
  }

  for (const name of ["hsb_blur-shape", "hsb_blur-colour"]) {
    test(`keeps the shape and changes the colours: ${name}`, () => {
      const { pixels } = draw(name);
      const alphas = (all: Uint8Array) => all.filter((_, i) => i % 4 === 3);
      expect(alphas(pixels)).toEqual(alphas(original.pixels));
      expect(differing(original, draw(name), 20)).toBeGreaterThan(5000);
    });
  }

  for (const name of ["hsb_blur-large", "hsb_blur-shape", "hsb_blur-colour"]) {
    test(`shows on the screen as it is exported: ${name}`, () => {
      const { picture, screen } = drawings[name]!;
      const onBlack = picture.pixels.map((value, i) => (i % 4 === 3 ? 255 : value));
      expect(
        differing({ ...picture, pixels: onBlack }, screen, COLOUR_TOLERANCE),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
      addsNoLight(name);
    });
  }
});

describe("hsb_blur averages hues round the colour circle", () => {
  /** One row, as red, green, blue and alpha for each pixel. */
  const rowOf = (name: string): number[][] => {
    const { width, pixels } = draw(name);
    return Array.from({ length: width }, (_, x) => [
      ...pixels.slice((100 * width + x) * 4, (100 * width + x) * 4 + 4),
    ]);
  };

  test("two reds give red", () => {
    for (const [red, green, blue] of rowOf("hsb_blur of two reds")) {
      expect(red).toBeGreaterThan(220);
      expect(Math.max(green!, blue!)).toBeLessThan(60);
    }
  });

  test("grey doesn't pull a colour towards red", () => {
    for (const [red, green, blue] of rowOf("hsb_blur of grey and blue")) {
      expect(Math.abs(red! - green!)).toBeLessThanOrEqual(ROUNDING);
      expect(blue).toBeGreaterThanOrEqual(red! - ROUNDING);
    }
  });

  test("opposite hues go over into each other without a hard rim", () => {
    const row = rowOf("hsb_blur of red and cyan");
    for (let x = 1; x < row.length; x++) {
      const step = Math.max(
        ...row[x]!.map((value, channel) => Math.abs(value - row[x - 1]![channel]!)),
      );
      expect(step).toBeLessThan(80);
    }
  });

  test("changes nothing when nothing around a pixel counts", () => {
    expect(
      differing(original, draw("hsb_blur of nothing around"), ROUNDING),
    ).toBe(0);
  });
});
