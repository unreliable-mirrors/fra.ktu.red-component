import { describe, expect, test } from "bun:test";
import { placeInVideo } from "../dist/helpers/video_time.js";

describe("where a video is at a time of the scene", () => {
  const video = { duration: 2, timeFrom: 0, timeLength: -1, speed: 1 };
  const places = (settings: Partial<typeof video>, ...times: number[]) =>
    times.map((time) => +placeInVideo(time, { ...video, ...settings }).toFixed(6));

  test("it starts over at its end, each time", () => {
    expect(places({}, 0, 1.5, 2, 2.5, 7)).toEqual([0, 1.5, 0, 0.5, 1]);
    expect(places({ speed: 2 }, 0.75, 1, 1.25)).toEqual([1.5, 0, 0.5]);
  });

  test("with timeFrom it starts over from there", () => {
    expect(places({ timeFrom: 0.5 }, 0, 1, 1.5, 2)).toEqual([0.5, 1.5, 0.5, 1]);
  });

  test("a timeFrom after its end counts as none", () => {
    expect(places({ timeFrom: 2 }, 0, 1.5, 2.5)).toEqual([0, 1.5, 0.5]);
  });

  test("timeLength ends it earlier, and never later than the file", () => {
    expect(places({ timeFrom: 0.5, timeLength: 1 }, 0.75, 1.25)).toEqual([1.25, 0.75]);
    expect(places({ timeFrom: 0.5, timeLength: 9 }, 1, 1.75)).toEqual([1.5, 0.75]);
    expect(places({ timeLength: 0 }, 1.5)).toEqual([1.5]);
    expect(places({ timeLength: NaN }, 1.5)).toEqual([1.5]);
  });

  test("while its duration isn't known it goes on", () => {
    for (const duration of [NaN, Infinity]) expect(places({ duration, timeFrom: 1 }, 5)).toEqual([6]);
  });
});
