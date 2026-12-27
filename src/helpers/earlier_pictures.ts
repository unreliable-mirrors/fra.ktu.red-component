import {
  type FilterSystem,
  type Point,
  Rectangle,
  Texture,
  TextureSource,
} from "pixi.js";
import { DataStore } from "../ktu/ui/core/data_store.js";

/** The scene's time is counted in steps of 1/30 second, however often it is drawn. */
const STEP_MS = 1000 / 30;
/** Times are sums of fractions, and one that is a hair too small must not miss its step. */
const ROUNDING_MS = 0.01;

export type EarlierPicture = {
  /** The upper left part of it, `used` wide and high, is the picture. Its colours are multiplied by alpha. */
  texture: Texture;
  /** Which part of the texture that is, from 0 to 1. */
  used: [width: number, height: number];
  /** Where in the scene it was. */
  place: Rectangle;
  /** How many steps ago it was due. It can be made later than that, if nothing was drawn in between. */
  stepsAgo: number;
};

type Kept = {
  texture: Texture;
  used: [width: number, height: number];
  place: Rectangle;
  /** The step that it was due in. */
  dueIn: number;
  /** The step and the time that it was made at. */
  madeIn: number;
  madeAt: number;
  /** The step from which on nothing was there to keep. */
  goneIn?: number;
};

/** What is kept for the preview, or for an export. */
type Show = {
  /** The newest first. */
  pictures: Kept[];
  /** The step and the time that were drawn last. */
  step: number | undefined;
  time: number;
  /** Of the scene. */
  size: string;
};

const everyOne = new Set<EarlierPictures>();
/** For each scene, whoever draws it apart from the others now. The last one is the one that draws. */
const drawnApart = new Map<string, object[]>();
const NOT_APART = {};

/**
 * For whatever draws a scene from its beginning, such as an export, while something else shows it too. Shaders that keep
 * earlier pictures then begin without any. The function that this returns ends that: they go on with those they had.
 */
export const keepPicturesApart = (sceneStateId: string): (() => void) => {
  const show = {};
  const shows = drawnApart.get(sceneStateId) ?? [];
  drawnApart.set(sceneStateId, [...shows, show]);
  return () => {
    const others = drawnApart.get(sceneStateId)!.filter((other) => other !== show);
    drawnApart.set(sceneStateId, others);
    for (const one of everyOne) one.forget(show);
  };
};

/**
 * What a shader got to draw on at earlier times, for as many pictures as it asks for. The scene's time decides which: one
 * is due each time that a multiple of so many steps is reached, and the first drawing from then on is kept. When time
 * jumps back, or the scene gets another size, they are gone.
 */
export class EarlierPictures {
  private shows = new Map<object, Show>();

  constructor(private sceneStateId: string) {
    everyOne.add(this);
  }

  /** Those made before this step, and due at most so many steps ago. The newest first. */
  get(mostStepsAgo: number): EarlierPicture[] {
    const { step } = this.getTime();
    return this.getShow()
      .pictures.filter(
        ({ madeIn, dueIn }) => madeIn < step && step - dueIn <= mostStepsAgo,
      )
      .map((picture) => this.describe(picture, step));
  }

  /**
   * What was seen so many steps ago, at least 1: the last one made until then. For a `spacing` of 1 and a `count` of at
   * least that many steps. Undefined if there was none yet, and "nothing" if there was nothing to keep any more.
   */
  at(stepsAgo: number): EarlierPicture | "nothing" | undefined {
    const { step } = this.getTime();
    const then = step - stepsAgo;
    const picture = this.getShow().pictures.find(({ madeIn }) => madeIn <= then);
    if (!picture) return undefined;
    return picture.goneIn !== undefined && picture.goneIn <= then
      ? "nothing"
      : this.describe(picture, step);
  }

  /**
   * To be called in each drawing of the shader, before it draws. Keeps the part `place` of `input`, which begins at `start`,
   * both in the scene, if a picture is due. One is due every `spacing` steps, and `count` that were made before are kept.
   */
  keep(
    filterManager: FilterSystem,
    input: Texture,
    start: Point,
    place: Rectangle,
    spacing: number,
    count: number,
  ): void {
    const show = this.getShow();
    const { step, time } = this.getTime();
    const { pictures } = show;
    const due = Math.floor(step / spacing) * spacing;
    const isDue = due > (show.step ?? step - 1);
    // While time stands still, what is edited, or loads only now, is in the picture of this moment too.
    const again = !isDue && pictures[0]?.madeAt === time;
    show.step = step;
    show.time = time;

    if (isDue || again) {
      const old = again
        ? pictures.shift()
        : pictures.length > count
          ? pictures.pop()
          : undefined;
      const dueIn = again ? old!.dueIn : due;
      if (place.width > 0 && place.height > 0) {
        const { texture, used } = this.copy(filterManager, input, start, place, old?.texture);
        pictures.unshift({
          texture,
          used,
          place: place.clone(),
          dueIn,
          madeIn: step,
          madeAt: time,
        });
      } else {
        old?.texture.destroy(true);
        if (pictures[0]) pictures[0].goneIn ??= step;
      }
    }
    // Fewer are asked for than before.
    for (const { texture } of pictures.splice(count + 1)) texture.destroy(true);
  }

  /** Frees everything. It can be used again. */
  clear(): void {
    for (const show of [...this.shows.keys()]) this.forget(show);
  }

  destroy(): void {
    this.clear();
    everyOne.delete(this);
  }

  /** Only for `keepPicturesApart`. */
  forget(key: object): void {
    for (const { texture } of this.shows.get(key)?.pictures ?? []) {
      texture.destroy(true);
    }
    this.shows.delete(key);
  }

  private describe({ texture, used, place, dueIn }: Kept, step: number): EarlierPicture {
    return { texture, used, place, stepsAgo: step - dueIn };
  }

  private getTime(): { step: number; time: number } {
    const time: number =
      DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".elapsedTime",
      ) || 0;
    return { step: Math.floor((time + ROUNDING_MS) / STEP_MS), time };
  }

  private getShow(): Show {
    const key = drawnApart.get(this.sceneStateId)?.at(-1) ?? NOT_APART;
    const { time } = this.getTime();
    const store = DataStore.getInstance();
    const size = ["width", "height"]
      .map((side) => store.getStore(this.sceneStateId + "." + side))
      .join("x");
    const show = this.shows.get(key);
    if (show && time >= show.time && size === show.size) {
      return show;
    }
    this.forget(key);
    const next = { pictures: [], step: undefined, time, size };
    this.shows.set(key, next);
    return next;
  }

  /** Into `old` if it is there and fits. The format is that of the input, so nothing is rounded. */
  private copy(
    { renderer }: FilterSystem,
    input: Texture,
    start: Point,
    place: Rectangle,
    old: Texture | undefined,
  ): Pick<Kept, "texture" | "used"> {
    const { source } = input;
    const { resolution, format } = source;
    const width = Math.ceil(place.width * resolution);
    const height = Math.ceil(place.height * resolution);
    let texture = old;
    // A layer that turns or grows is a little larger or smaller each time.
    const fits =
      old &&
      old.source.format === format &&
      old.source.pixelWidth >= width &&
      old.source.pixelHeight >= height &&
      old.source.pixelWidth * old.source.pixelHeight <= 2 * width * height;
    if (!fits) {
      old?.destroy(true);
      texture = new Texture({
        source: new TextureSource({
          width,
          height,
          format,
          scaleMode: "linear",
          // PixiJS would take away what isn't drawn for a while, and this can't be loaded again.
          autoGarbageCollect: false,
        }),
      });
    }
    renderer.renderTarget.copyToTexture(
      input,
      texture!,
      {
        x: Math.round((place.x - start.x) * resolution),
        y: Math.round((place.y - start.y) * resolution),
      },
      { width, height },
      { x: 0, y: 0 },
    );
    const { pixelWidth, pixelHeight } = texture!.source;
    return { texture: texture!, used: [width / pixelWidth, height / pixelHeight] };
  }
}
