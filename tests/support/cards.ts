import type { LaunchOptions } from "puppeteer-core";

export type Card = {
  /** How to start a browser that draws with it. */
  options: LaunchOptions;
  /** Whether that is what the browser calls it. */
  isWanted: (name: string) => boolean;
};

/** What a browser draws with if it doesn't use a graphics card. */
const isNoCard = (name: string): boolean =>
  /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);

/** In Windows, computers with two cards only use the asked one with Direct3D 11 named too. */
const DIRECT3D = process.platform === "win32" ? ["--use-angle=d3d11"] : [];

const card = (args: string[], brand: RegExp): Card => ({
  options: { args },
  isWanted: (name) => brand.test(name) && !isNoCard(name),
});

/**
 * What `check:card` can be told to draw with. Another browser would be one more of these: `options` can name it, and where it
 * is. A graphics card in a processor is the one that takes little power.
 */
export const CARDS: Record<string, Card> = {
  amd: card([...DIRECT3D, "--force_low_power_gpu"], /\bAMD\b|\bATI\b|radeon/i),
  nvidia: card(
    [...DIRECT3D, "--force_high_performance_gpu"],
    /nvidia|geforce/i,
  ),
  intel: card([...DIRECT3D, "--force_low_power_gpu"], /\bintel\b/i),
  /** Whichever the browser takes by itself. */
  default: card([], /./),
  /** Another browser, with whichever card it takes. */
  firefox: {
    options: {
      browser: "firefox",
      executablePath: process.env.TEST_FIREFOX,
      extraPrefsFirefox: {
        // Otherwise it names a similar card instead of this one.
        "webgl.sanitize-unmasked-renderer": false,
      },
    },
    isWanted: (name) => !isNoCard(name),
  },
};
