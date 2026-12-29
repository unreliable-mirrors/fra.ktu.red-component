import {
  type FilterSystem,
  type Point,
  Rectangle,
  type Texture,
  type TEXTURE_FORMATS,
} from "pixi.js";
import { createKeptTexture } from "./last_result.js";
import { getSceneTime, Shows, STEP_MS } from "./shows.js";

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

/** When exactly a picture was made. */
export type Moment = {
  /** In whole steps, and in steps of the time that went by. */
  madeStepsAgo: number;
  age: number;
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

/** Where the copies of the preview are, or those of an export. */
export type PictureStore = {
  /** Room for a copy of so many pixels, in the upper left part of the frame. `old` is a copy that isn't needed any more. */
  find(width: number, height: number, format: TEXTURE_FORMATS, old: Texture | undefined): Texture;
  free(texture: Texture): void;
  destroy(): void;
};

/** A texture for each copy, which can have any size. */
const SEPARATE_TEXTURES: PictureStore = {
  find(width, height, format, old) {
    // A layer that turns or grows is a little larger or smaller each time.
    const fits =
      old &&
      old.source.format === format &&
      old.source.pixelWidth >= width &&
      old.source.pixelHeight >= height &&
      old.source.pixelWidth * old.source.pixelHeight <= 2 * width * height;
    if (fits) return old;
    old?.destroy(true);
    return createKeptTexture(width, height, { format, scaleMode: "linear" });
  },
  free: (texture) => texture.destroy(true),
  destroy: () => {},
};

/** What is kept for the preview, or for an export. */
type Show = {
  store: PictureStore;
  /** The newest first. */
  pictures: Kept[];
  /** The step that was drawn last. */
  step: number | undefined;
};

/**
 * What a shader got to draw on at earlier times, for as many pictures as it asks for. The scene's time decides which: one
 * is due each time that a multiple of so many steps is reached, and the first drawing from then on is kept. When time
 * jumps back, or the scene gets another size, they are gone.
 */
export class EarlierPictures {
  private shows: Shows<Show>;
  private empty: (show: Show) => void;

  constructor(
    private sceneStateId: string,
    createStore: () => PictureStore = () => SEPARATE_TEXTURES,
  ) {
    const empty = (show: Show) => {
      for (const { texture } of show.pictures.splice(0)) show.store.free(texture);
      show.step = undefined;
    };
    this.shows = new Shows<Show>(
      sceneStateId,
      () => ({ store: createStore(), pictures: [], step: undefined }),
      (show) => {
        empty(show);
        show.store.destroy();
      },
      empty,
    );
    this.empty = empty;
  }

  /** Those made before this step, and due at most so many steps ago. The newest first. */
  get(mostStepsAgo: number): EarlierPicture[] {
    const { step } = getSceneTime(this.sceneStateId);
    return this.shows.get()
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
    const { step } = getSceneTime(this.sceneStateId);
    const then = step - stepsAgo;
    const picture = this.shows.get().pictures.find(({ madeIn }) => madeIn <= then);
    if (!picture) return undefined;
    return picture.goneIn !== undefined && picture.goneIn <= then
      ? "nothing"
      : this.describe(picture, step);
  }

  /** All that were made before this very moment, also in this step. The newest first. */
  getAll(): (EarlierPicture & Moment)[] {
    const { step, time } = getSceneTime(this.sceneStateId);
    return this.shows
      .get()
      .pictures.filter(({ madeAt }) => madeAt < time)
      .map((picture) => ({
        ...this.describe(picture, step),
        madeStepsAgo: step - picture.madeIn,
        age: (time - picture.madeAt) / STEP_MS,
      }));
  }

  /** Forgets those of whatever draws now. */
  startAgain(): void {
    this.empty(this.shows.get());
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
    const show = this.shows.get();
    const { step, time } = getSceneTime(this.sceneStateId);
    const { pictures, store } = show;
    const due = Math.floor(step / spacing) * spacing;
    const isDue = due > (show.step ?? step - 1);
    // While time stands still, what is edited, or loads only now, is in the picture of this moment too.
    const again = !isDue && pictures[0]?.madeAt === time;
    show.step = step;
    this.shows.drawnAt(time);

    if (isDue || again) {
      const old = again
        ? pictures.shift()
        : pictures.length > count
          ? pictures.pop()
          : undefined;
      const dueIn = again ? old!.dueIn : due;
      if (place.width > 0 && place.height > 0) {
        const { texture, used } = this.copy(filterManager, input, start, place, store, old?.texture);
        pictures.unshift({
          texture,
          used,
          place: place.clone(),
          dueIn,
          madeIn: step,
          madeAt: time,
        });
      } else {
        if (old) store.free(old.texture);
        if (pictures[0]) pictures[0].goneIn ??= step;
      }
    }
    // Fewer are asked for than before.
    for (const { texture } of pictures.splice(count + 1)) store.free(texture);
  }

  /** Frees everything. It can be used again. */
  clear(): void {
    this.shows.clear();
  }

  destroy(): void {
    this.shows.destroy();
  }

  private describe({ texture, used, place, dueIn }: Kept, step: number): EarlierPicture {
    return { texture, used, place, stepsAgo: step - dueIn };
  }

  /** The format is that of the input, so nothing is rounded. */
  private copy(
    { renderer }: FilterSystem,
    input: Texture,
    start: Point,
    place: Rectangle,
    store: PictureStore,
    old: Texture | undefined,
  ): Pick<Kept, "texture" | "used"> {
    const { source } = input;
    const { resolution, format } = source;
    const width = Math.ceil(place.width * resolution);
    const height = Math.ceil(place.height * resolution);
    const texture = store.find(width, height, format, old);
    const { frame } = texture;
    renderer.renderTarget.copyToTexture(
      input,
      texture,
      {
        x: Math.round((place.x - start.x) * resolution),
        y: Math.round((place.y - start.y) * resolution),
      },
      { width, height },
      { x: frame.x, y: frame.y },
    );
    const { pixelWidth, pixelHeight } = texture.source;
    return { texture, used: [width / pixelWidth, height / pixelHeight] };
  }
}
