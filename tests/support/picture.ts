import { PNG } from "pngjs";

/** Pixels as rows of red, green, blue and alpha. Colours are multiplied by alpha, as the shaders get and give them. */
export type Picture = {
  width: number;
  height: number;
  pixels: Uint8Array;
};

export const WIDTH = 300;
export const HEIGHT = 200;

type Colour = [red: number, green: number, blue: number, alpha: number];

const hue = (h: number): [number, number, number] =>
  [5, 3, 1].map((n) => {
    const k = (n + h * 6) % 6;
    return 255 * (1 - Math.max(0, Math.min(k, 4 - k, 1)));
  }) as [number, number, number];

const paint = (
  colourAt: (x: number, y: number) => Colour,
  width = WIDTH,
): Buffer => {
  const png = new PNG({ width, height: HEIGHT });
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < width; x++) {
      png.data.set(colourAt(x, y).map(Math.round), (y * width + x) * 4);
    }
  }
  return PNG.sync.write(png);
};

const TRANSPARENT: Colour = [0, 0, 0, 0];
const SQUARES: Colour[] = [
  [255, 0, 0, 255],
  [0, 255, 0, 255],
  [0, 0, 255, 255],
  [255, 255, 0, 255],
];

/**
 * What every shader is drawn over: greys from black to white, every hue, squares in strong colours, an orange strip
 * from transparent to opaque, a shaded ball, and nothing between them. Its sides differ, and aren't powers of two, as
 * graphics cards round the size of a picture up to one.
 */
export const paintTestPicture = (): Buffer =>
  paint((x, y) => {
    if (y < 40) {
      const grey = (255 * x) / (WIDTH - 1);
      return [grey, grey, grey, 255];
    }
    if (y < 80) {
      return [...hue(x / WIDTH), 255];
    }
    if (y >= 90 && y < 130 && x >= 10 && x < 190 && (x - 10) % 45 < 40) {
      return SQUARES[Math.floor((x - 10) / 45)]!;
    }
    if (y >= 150 && x < 180) {
      return [255, 140, 0, (255 * x) / 179];
    }
    if (Math.hypot(x - 260, y - 140) < 30) {
      const light = Math.max(0, 1 - Math.hypot(x - 250, y - 130) / 50);
      return [230 * light, 60 + 180 * light, 90 + 160 * light, 255];
    }
    return TRANSPARENT;
  });

/** For the masks, which look at how light another layer is: black to white, with a white and a black disc. */
export const paintMaskPicture = (): Buffer =>
  paint((x, y) => {
    const grey =
      Math.hypot(x - 80, y - 100) < 40
        ? 255
        : Math.hypot(x - 220, y - 100) < 40
          ? 0
          : (255 * x) / (WIDTH - 1);
    return [grey, grey, grey, 255];
  });

const COLOURS: [number, number, number][] = [
  [255, 0, 0],
  [0, 0, 255],
  [10, 20, 30],
  [250, 240, 245],
  [90, 160, 60],
  [200, 60, 120],
];

/** The same transparency everywhere: greys from black to white, every hue from white to black, and a few colours. */
export const paintColours = (alpha = 255): Buffer =>
  paint((x, y) => {
    const light = (255 * x) / (WIDTH - 1);
    const colour: [number, number, number] =
      y < 40
        ? [light, light, light]
        : y < 160
          ? hue(x / WIDTH)
          : COLOURS[Math.floor(x / 50)]!;
    const white = y >= 40 && y < 120 ? (120 - y) / 80 : 0;
    const black = y >= 120 && y < 160 ? (y - 120) / 40 : 0;
    const [red, green, blue] = colour.map(
      (value) => (value + (255 - value) * white) * (1 - black),
    ) as [number, number, number];
    return [red, green, blue, alpha];
  });

/** One colour everywhere. */
export const paintFlatPicture = (alpha = 255): Buffer =>
  paint(() => [200, 60, 120, alpha]);

/** One colour on the left, and another on the right. */
export const paintTwoColours = (
  left: [number, number, number],
  right: [number, number, number],
  alpha = 255,
): Buffer => paint((x) => [...(x < WIDTH / 2 ? left : right), alpha]);

/** What is in the upper left, upper right, lower left and lower right quarter of a picture. */
export const QUARTERS = {
  red: [255, 0, 0],
  green: [0, 255, 0],
  blue: [0, 0, 255],
  yellow: [255, 255, 0],
} as const;

/** Its corners can be told apart, however it is turned and flipped. */
export const paintQuarters = (width = WIDTH): Buffer =>
  paint((x, y) => {
    const { red, green, blue, yellow } = QUARTERS;
    const [left, right] = y < HEIGHT / 2 ? [red, green] : [blue, yellow];
    return [...(x < width / 2 ? left : right), 255];
  }, width);

/** A red disc in the middle, and cyan around it. */
export const paintDisc = (): Buffer =>
  paint((x, y) =>
    Math.hypot(x + 0.5 - WIDTH / 2, y + 0.5 - HEIGHT / 2) < 50
      ? [255, 0, 0, 255]
      : [0, 255, 255, 255],
  );

/** An opaque rectangle with nothing around it. */
export const paintRectangle = (): Buffer =>
  paint((x, y) =>
    x >= 100 && x < 200 && y >= 60 && y < 140
      ? [255, 255, 255, 255]
      : TRANSPARENT,
  );

/**
 * What a stroke is hard to draw around: a sharp corner, a hole, a line as thin as a pixel, single pixels, a smooth edge, and
 * something that is half transparent all over.
 */
export const paintShapes = (): Buffer =>
  paint((x, y) => {
    const isInShape = (x: number, y: number) =>
      // A wedge that ends in a point.
      (x > 40 && x < 110 && Math.abs(y - 45) < (x - 40) * 0.2) ||
      (Math.abs(x - 80) < 28 && Math.abs(y - 140) < 28 && Math.hypot(x - 80, y - 140) > 14) ||
      (x > 140 && x < 220 && Math.abs(y - 30 - (x - 140) * 0.7) < 0.7);
    let count = 0;
    for (let i = 0; i < 64; i++) {
      count += Number(isInShape(x + ((i % 8) + 0.5) / 8, y + (Math.floor(i / 8) + 0.5) / 8));
    }
    const smooth = (70 - 2 * Math.hypot(x + 0.5 - 170, y + 0.5 - 145)) / 40;
    const isSingle = (x === 250 && y === 40) || (x === 270 && y === 70);
    const isFlat = x >= 230 && x < 270 && y >= 120 && y < 160;
    const alpha = Math.max(count / 64, Math.min(smooth, 1), Number(isSingle), isFlat ? 0.6 : 0);
    return [255, 140, 0, 255 * alpha];
  });

/** How many pixels each edge goes down for each one to the right. The last one is nearly upright. */
export const SLOPES = [1, 0.4, 0.13, 5];

/** How much of a pixel is below a line with this slope through the middle, from 0 to 1. */
export const belowSlope = (slope: number, x: number, y: number): number => {
  const PARTS = 16;
  let below = 0;
  for (let i = 0; i < PARTS * PARTS; i++) {
    const right = x + ((i % PARTS) + 0.5) / PARTS - WIDTH / 2;
    const down = y + (Math.floor(i / PARTS) + 0.5) / PARTS - HEIGHT / 2;
    below += Number(down > slope * right);
  }
  return below / PARTS ** 2;
};

/** Orange below a line with this slope, and blue or nothing above it, in whole pixels. */
export const paintSlope = (slope: number, transparent: boolean): Buffer =>
  paint((x, y) =>
    y + 0.5 - HEIGHT / 2 > slope * (x + 0.5 - WIDTH / 2)
      ? [255, 140, 0, 255]
      : transparent
        ? TRANSPARENT
        : [0, 60, 255, 255],
  );

/** The colour says where it is from: redder to the right, and greener further down. */
export const paintPlaces = (): Buffer =>
  paint((x, y) => [(255 * (x + 0.5)) / WIDTH, (255 * (y + 0.5)) / HEIGHT, 128, 255]);

/** As fine as it gets: black and white pixels in turn, or single white ones with black around them. */
export const paintFineTexture = (single: boolean): Buffer =>
  paint((x, y) => {
    const white = single ? x % 2 === 0 && y % 2 === 0 : (x + y) % 2 === 0;
    return white ? [255, 255, 255, 255] : [0, 0, 0, 255];
  });

/** As it is seen over the grey squares that stand for transparent. */
export const overSquares = (picture: Picture): Picture => {
  const pixels = new Uint8Array(picture.pixels.length);
  for (let i = 0; i < pixels.length; i += 4) {
    const x = (i / 4) % picture.width;
    const y = Math.floor(i / 4 / picture.width);
    const square = (Math.floor(x / 8) + Math.floor(y / 8)) % 2 ? 150 : 100;
    const through = 1 - picture.pixels[i + 3]! / 255;
    for (let c = 0; c < 3; c++) {
      pixels[i + c] = Math.min(
        255,
        Math.round(picture.pixels[i + c]! + square * through),
      );
    }
    pixels[i + 3] = 255;
  }
  return { ...picture, pixels };
};

export const toPng = (picture: Picture): Buffer => {
  const png = new PNG({ width: picture.width, height: picture.height });
  png.data.set(picture.pixels);
  return PNG.sync.write(png);
};

export const fromPng = (file: Uint8Array): Picture => {
  const png = PNG.sync.read(Buffer.from(file));
  return { width: png.width, height: png.height, pixels: png.data };
};

/** How far apart two pictures are at each pixel: the largest difference of its red, green, blue and alpha. */
export const differences = (a: Picture, b: Picture): Uint8Array => {
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(
      `The sizes differ: ${a.width}x${a.height} and ${b.width}x${b.height}`,
    );
  }
  const result = new Uint8Array(a.width * a.height);
  for (let i = 0; i < a.pixels.length; i++) {
    const difference = Math.abs(a.pixels[i]! - b.pixels[i]!);
    if (difference > result[i >> 2]!) {
      result[i >> 2] = difference;
    }
  }
  return result;
};

/** The first picture darkened, with red where the second differs by more than `threshold`. */
export const paintDifference = (
  a: Picture,
  b: Picture,
  threshold: number,
): Picture => paintHowFar(a, b, threshold, threshold);

/** The same, but orange where it differs by more than `slightly` and red only where it does by more than `clearly`. */
export const paintHowFar = (
  a: Picture,
  b: Picture,
  slightly: number,
  clearly: number,
): Picture => {
  const pixels = Uint8Array.from(a.pixels, (value, i) =>
    i % 4 === 3 ? 255 : value / 4,
  );
  differences(a, b).forEach((difference, i) => {
    if (difference > slightly) {
      pixels.set([255, difference > clearly ? 0 : 160, 0, 255], i * 4);
    }
  });
  return { ...a, pixels };
};
