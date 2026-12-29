import { DataStore } from "../ktu/ui/core/data_store.js";

/** The scene's time is counted in steps of 1/30 second, however often it is drawn. */
export const STEP_MS = 1000 / 30;
/** Times are sums of fractions, and one that is a hair too small must not miss its step. */
const ROUNDING_MS = 0.01;

export type SceneTime = { step: number; time: number };

export const getSceneTime = (sceneStateId: string): SceneTime => {
  const time: number =
    DataStore.getInstance().getStore("instances." + sceneStateId + ".elapsedTime") || 0;
  return { step: Math.floor((time + ROUNDING_MS) / STEP_MS), time };
};

const everyOne = new Set<Shows<any>>();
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
 * What a shader remembers of earlier drawings: one for the preview, and one for each export. When time jumps back, or the
 * scene gets another size, it begins with a new one. With `empty`, it goes on with the old one after a jump, once that is
 * emptied, so that textures of the same size need not be made again.
 */
export class Shows<Kept> {
  private shows = new Map<object, { kept: Kept; time: number; size: string }>();

  constructor(
    private sceneStateId: string,
    private create: () => Kept,
    private free: (kept: Kept) => void,
    private empty?: (kept: Kept) => void,
  ) {
    everyOne.add(this);
  }

  /** What belongs to whatever draws now. */
  get(): Kept {
    const key = drawnApart.get(this.sceneStateId)?.at(-1) ?? NOT_APART;
    const { time } = getSceneTime(this.sceneStateId);
    const store = DataStore.getInstance();
    const size = ["width", "height"]
      .map((side) => store.getStore(this.sceneStateId + "." + side))
      .join("x");
    const show = this.shows.get(key);
    if (show && size === show.size) {
      if (time >= show.time) return show.kept;
      if (this.empty) {
        this.empty(show.kept);
        show.time = time;
        return show.kept;
      }
    }
    this.forget(key);
    const kept = this.create();
    this.shows.set(key, { kept, time, size });
    return kept;
  }

  /** To be called once something was drawn at this time. Going back behind it is a jump. */
  drawnAt(time: number): void {
    const key = drawnApart.get(this.sceneStateId)?.at(-1) ?? NOT_APART;
    const show = this.shows.get(key);
    if (show) show.time = time;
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
    const show = this.shows.get(key);
    if (show) this.free(show.kept);
    this.shows.delete(key);
  }
}
