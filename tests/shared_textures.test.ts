import { describe, expect, test } from "bun:test";
import { COPIES_PER_PAGE, PAGES, planPages } from "../dist/helpers/shared_textures.js";

const MOST = 2 ** 25;
const plan = (width: number, height: number, longestSide = 16384) => {
  const { columns, rows, ...copy } = planPages(width, height, MOST, longestSide);
  expect(columns * rows).toBe(COPIES_PER_PAGE);
  expect(columns * copy.width).toBeLessThanOrEqual(longestSide);
  expect(rows * copy.height).toBeLessThanOrEqual(longestSide);
  const pixels = PAGES * COPIES_PER_PAGE * copy.width * copy.height;
  expect(pixels).toBeLessThanOrEqual(MOST);
  return { ...copy, pixels };
};

describe("how large copies are that share textures", () => {
  test("those of a small scene are as large as the scene", () => {
    expect(plan(300, 200)).toMatchObject({ width: 300, height: 200 });
    expect(plan(1280, 720)).toMatchObject({ width: 1280, height: 720 });
  });

  test("those of a large scene are smaller, so that they take 134 MB at most", () => {
    expect(plan(1920, 1080)).toMatchObject({ width: 1365, height: 768 });
    for (const [width, height] of [[1920, 1080], [3840, 2160], [1080, 1920], [8000, 500]] as const) {
      const { pixels, ...copy } = plan(width, height);
      expect(pixels).toBeGreaterThan(0.98 * MOST);
      expect(copy.width / copy.height).toBeCloseTo(width / height, 0);
    }
  });

  test("they fit on what the graphics card can hold", () => {
    expect(plan(1920, 1080, 4096)).toMatchObject({ width: 1365, height: 768 });
    expect(plan(1920, 1080, 2048)).toMatchObject({ width: 910, height: 512 });
    expect(plan(100000, 10, 2048).height).toBeGreaterThanOrEqual(1);
  });
});
