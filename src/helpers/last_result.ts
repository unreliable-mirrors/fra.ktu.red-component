import { Texture, TextureSource, type TextureSourceOptions } from "pixi.js";
import { getSceneTime, Shows } from "./shows.js";

/** After as many steps without a drawing it is no movement any more, but another moment. */
const MOST_STEPS = 30;

/** One step of 1/30 second of the scene's time, for whoever draws its result from that of the step before. */
export type ResultStep = {
  /** The number of this step in the scene. */
  step: number;
  /** How many steps it is after the last one. More than 1 if nothing was drawn in between. */
  steps: number;
  /** Whether there is a result to go on from. Otherwise it begins with the true picture. */
  hasEarlier: boolean;
  /**
   * A texture that belongs to this step. It is made if it isn't there, or if `fits` says that it is no good any more, and may
   * have anything in it.
   */
  now(name: string, create: () => Texture, fits?: (texture: Texture) => boolean): Texture;
  /** The same one of the step before, if there is any to go on from. */
  earlier(name: string): Texture | undefined;
  /** Like `now`, for what no other step needs. */
  shared(name: string, create: () => Texture): Texture;
  /** What a texture is for, such as a size, so that the next step can tell whether it is of use. */
  notes: Record<string, unknown>;
  earlierNotes: Record<string, unknown>;
};

type Turn = { textures: Map<string, Texture>; notes: Record<string, unknown> };

/** The last two steps, so that one can be drawn again while time stands still. */
type Kept = {
  turns: [Turn, Turn];
  shared: Map<string, Texture>;
  /** Which of the turns is the step that was drawn last. */
  now: 0 | 1;
  step: number | undefined;
  steps: number;
  hasEarlier: boolean;
  /** The time when its result was made. */
  madeAt: number;
};

/** For what is kept from one step to the next. Without other options its pixels are read one by one, and have 8 bits. */
export const createKeptTexture = (
  width: number,
  height: number,
  options: TextureSourceOptions = {},
): Texture =>
  new Texture({
    source: new TextureSource({
      width,
      height,
      scaleMode: "nearest",
      format: "rgba8unorm",
      // PixiJS would take away what isn't drawn for a while, and this can't be loaded again.
      autoGarbageCollect: false,
      ...options,
    }),
  });

const newTurn = (): Turn => ({ textures: new Map(), notes: {} });

const findOrCreate = (
  textures: Map<string, Texture>,
  name: string,
  create: () => Texture,
  fits: (texture: Texture) => boolean = () => true,
): Texture => {
  const old = textures.get(name);
  if (old && fits(old)) return old;
  old?.destroy(true);
  const texture = create();
  textures.set(name, texture);
  return texture;
};

/**
 * What a shader needs that goes on from its own last result. That is made once for each step of 1/30 second of the scene's time,
 * by the first drawing in it, so it is the same however often the scene is drawn. The preview and each export have their
 * own. It begins afresh when time jumps, and when the scene gets another size.
 */
export class LastResult {
  private shows: Shows<Kept>;

  constructor(private sceneStateId: string) {
    this.shows = new Shows<Kept>(
      sceneStateId,
      () => ({
        turns: [newTurn(), newTurn()],
        shared: new Map(),
        now: 0,
        step: undefined,
        steps: 0,
        hasEarlier: false,
        madeAt: 0,
      }),
      ({ turns, shared }) => {
        for (const textures of [...turns.map(({ textures }) => textures), shared]) {
          for (const texture of textures.values()) texture.destroy(true);
        }
      },
    );
  }

  /**
   * To be called in each drawing. Calls `make` if the result of this step isn't there yet, or has to be made again: with
   * `startsAgain`, or while time stands still, as what is edited or loads only now belongs to this step too.
   */
  draw(startsAgain: boolean, make: (step: ResultStep) => void): void {
    const kept = this.shows.get();
    const { step, time } = getSceneTime(this.sceneStateId);
    const isFirst = kept.step === undefined;
    const isNext = isFirst || step > kept.step!;
    if (isNext) {
      kept.now = kept.now === 0 ? 1 : 0;
      kept.steps = isFirst ? 0 : step - kept.step!;
      kept.hasEarlier = !isFirst && kept.steps <= MOST_STEPS;
      kept.step = step;
    }
    this.shows.drawnAt(time);
    if (!isNext && !startsAgain && time !== kept.madeAt) return;
    if (startsAgain) kept.hasEarlier = false;
    kept.madeAt = time;
    make(this.describe(kept, step));
  }

  /** A texture of the step that was drawn last. */
  get(name: string): Texture | undefined {
    const { turns, now } = this.shows.get();
    return turns[now].textures.get(name);
  }

  /** Frees everything. It can be used again. */
  clear(): void {
    this.shows.clear();
  }

  destroy(): void {
    this.shows.destroy();
  }

  private describe(kept: Kept, step: number): ResultStep {
    const { turns, shared, now, steps, hasEarlier } = kept;
    const [turn, before] = now === 0 ? turns : [turns[1], turns[0]];
    return {
      step,
      steps,
      hasEarlier,
      now: (name, create, fits) => findOrCreate(turn.textures, name, create, fits),
      earlier: (name) => (hasEarlier ? before.textures.get(name) : undefined),
      shared: (name, create) => findOrCreate(shared, name, create),
      notes: turn.notes,
      earlierNotes: before.notes,
    };
  }
}
