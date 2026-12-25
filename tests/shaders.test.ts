import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { AVAILABLE_SHADERS, CATEGORIZED_SHADERS } from "../dist/index.js";
import { drawScenes } from "./support/browser.ts";
import {
  differences,
  fromPng,
  overSquares,
  paintDifference,
  toPng,
  type Picture,
} from "./support/picture.ts";
import { CHECK_SCENES, REFERENCE_SCENES } from "./support/scenes.ts";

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
const SCREEN_TOLERANCE = 600;

/** Bugs, each with a test that fails until it is fixed. Then the test says so, and its line here has to go. */
const KNOWN_BUGS = new Set([
  // These take colours as they are, while they come multiplied by alpha. So where a picture is transparent, light is
  // added to what lies under it. Luma Key's own transparency does the same.
  "negative keeps transparent transparent",
  "anaglyph adds no light",
  "bayer_dithering adds no light",
  "brightness_posterize adds no light",
  "luma_key adds no light",
  "negative adds no light",
  "posterize adds no light",
  "primary_dithering adds no light",
  "recolour adds no light",
  // Next to the right and bottom edge they take the colours around a pixel, but only its own alpha.
  "blur adds no light",
  "hsb_blur adds no light",
]);

const check = (name: string, run: () => void) =>
  (KNOWN_BUGS.has(name) ? test.failing : test)(name, run);

const { drawings, cameras, videos, errors } = await drawScenes({
  ...REFERENCE_SCENES,
  ...CHECK_SCENES,
});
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
const CHANGES_NOTHING = ["adjustment", "light_split"];

/** How far these move or spread colours, in pixels, so what is transparent can get some of them. */
const REACH: Record<string, number> = {
  anaglyph: 10,
  blur: 5,
  crosses: 10,
  hnoise: 1,
  hsb_blur: 5,
  outer_stroke: 3,
  pixelate: 10,
  // It moves nothing, but colours some pixels right beside an edge, whose alpha is not quite 0. That is for the bug
  // of "adds no light".
  recolour: 1,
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

describe("every shader", () => {
  for (const type of AVAILABLE_SHADERS) {
    // What Mask To is on is only a mask: its colours don't show.
    const own = type === "mask_to" ? draw("mask picture") : original;

    check(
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

    check(`${type} at dry/wet 0 gives the original back`, () => {
      expect(differing(own, draw(`${type} off`), ROUNDING)).toBe(0);
    });

    check(`${type} keeps transparent transparent`, () => {
      const places = transparentPixels(original, REACH[type] ?? 0);
      expect(places.length).toBeGreaterThan(1000);
      const { pixels } = draw(type);
      const coloured = places.filter((i) =>
        [0, 1, 2, 3].some((channel) => pixels[i * 4 + channel]! > ROUNDING),
      );
      expect(coloured.length).toBe(0);
    });

    // Colours are multiplied by alpha, so none can be more than it.
    check(`${type} adds no light`, () => {
      const { pixels } = draw(type);
      const tooLight = pixels.filter(
        (value, i) => i % 4 !== 3 && value > pixels[i | 3]! + ROUNDING,
      );
      expect(tooLight.length).toBe(0);
    });

    check(`${type} does the same on a layer as on the scene`, () => {
      expect(
        differing(draw(type), draw(`${type} on a layer`), ROUNDING),
      ).toBeLessThanOrEqual(PIXEL_TOLERANCE);
    });

    check(`${type} looks the same in an old file`, () => {
      const now = type === "luma_key" ? "luma_key with one threshold" : type;
      expect(
        differing(draw(now), draw(`${type} in an old file`), ROUNDING),
      ).toBe(0);
    });

    check(`${type} shows on the screen as it is exported`, () => {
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

describe("masks", () => {
  for (const type of ["mask_from", "mask_to"]) {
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

  for (const type of ["mask_from", "mask_to"]) {
    for (const off of ["at dry/wet 0", "switched off"]) {
      test(`${type} a smaller layer gives the original back ${off}`, () => {
        const own = type === "mask_to" ? draw("mask picture") : original;
        expect(
          differing(own, draw(`${type} a smaller layer, ${off}`), ROUNDING),
        ).toBe(0);
      });
    }
  }

  // Known bug: it multiplies by alpha a second time.
  test.failing("a mask keeps what is half transparent", () => {
    expect(
      differing(original, draw("mask_from that hides nothing"), ROUNDING),
    ).toBe(0);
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
  // Known bugs: the shaders take the picture for as large as the texture it is drawn in, whose sides are powers of two.
  for (const type of ["blur", "hsb_blur"]) {
    test.failing(`${type} treats all edges the same`, () => {
      const drawn = draw(`${type}, small`);
      // The layer is from 75 to 225, and from 50 to 150.
      const [left, right] = [alphaAt(drawn, 76, 100), alphaAt(drawn, 223, 100)];
      const [top, bottom] = [alphaAt(drawn, 150, 51), alphaAt(drawn, 150, 148)];
      expect(Math.abs(left - right)).toBeLessThanOrEqual(ROUNDING);
      expect(Math.abs(top - bottom)).toBeLessThanOrEqual(ROUNDING);
    });
  }

  test.failing("Outer Stroke is as thick as it says", () => {
    const drawn = draw("stroke, small");
    // The rectangle is from 120 to 180, and from 76 to 124; what is opaque on its middle lines is it and two strokes.
    let across = 0;
    let down = 0;
    for (let x = 0; x < drawn.width; x++) {
      across += Number(alphaAt(drawn, x, 100) > 127);
    }
    for (let y = 0; y < drawn.height; y++) {
      down += Number(alphaAt(drawn, 150, y) > 127);
    }
    expect(Math.abs((across - 60) / 2 - 12)).toBeLessThanOrEqual(1);
    expect(Math.abs((down - 48) / 2 - 12)).toBeLessThanOrEqual(1);
  });
});
