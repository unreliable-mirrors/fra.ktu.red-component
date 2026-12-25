import { md5 } from "js-md5";
import { Assets } from "pixi.js";
import { DataStore } from "../ktu/ui/core/data_store.js";

export const ASSETS_CLIENTS: Record<string, number[]> = {};
const VIDEO_EXT_REGEX = /\.(mp4|webm|ogv|mov|m4v)(\?.*)?(#.*)?$/i;

/**
 * Undefined if the scene doesn't have it. That is so for a moment while another scene takes the place of the one that is
 * open: the layers of the old scene can be drawn once more, with the assets of the new one.
 */
export const getAsset = (
  sceneStateId: string,
  key: string,
  layerId: number,
): string | undefined => {
  const assetsMap = DataStore.getInstance().getStore(
    sceneStateId + ".assets",
  ) as Record<string, string>;
  ASSETS_CLIENTS[key] ||= [];
  if (ASSETS_CLIENTS[key].indexOf(layerId) === -1) {
    ASSETS_CLIENTS[key].push(layerId);
  }
  return assetsMap[key];
};

/** How many layers wait for what is at each address. */
const waiting = new Map<string, number>();
/** How many layers have what is at each address. */
const users = new Map<string, number>();
/** The addresses that somebody else loaded. */
const foreign = new Set<string>();
/** What is being unloaded. Until that is done, loading it again would give what is about to be gone. */
const unloading = new Map<string, Promise<void>>();

const unloadIfUnused = async (address: string): Promise<void> => {
  if (waiting.has(address) || users.has(address) || foreign.has(address)) {
    return;
  }
  const unloaded = Assets.unload(address).finally(() =>
    unloading.delete(address),
  );
  unloading.set(address, unloaded);
  await unloaded;
};

/**
 * Loads what is at an address. By then it may not be wanted any more: this gives undefined, and what was loaded in vain
 * is let go of, unless something else has it too. Whoever gets it has it until `letGo`.
 */
export const loadIfWanted = async <Loaded>(
  address: string,
  isWanted: () => boolean,
): Promise<Loaded | undefined> => {
  if (
    Assets.cache.has(address) &&
    !waiting.has(address) &&
    !users.has(address) &&
    !unloading.has(address)
  ) {
    foreign.add(address);
  }
  waiting.set(address, (waiting.get(address) ?? 0) + 1);
  let loaded: Loaded;
  try {
    await unloading.get(address);
    loaded = await Assets.load<Loaded>(address);
  } catch (error) {
    if (isWanted()) throw error;
    return undefined;
  } finally {
    const left = waiting.get(address)! - 1;
    if (left > 0) {
      waiting.set(address, left);
    } else {
      waiting.delete(address);
    }
  }
  if (isWanted()) {
    users.set(address, (users.get(address) ?? 0) + 1);
    return loaded;
  }
  await unloadIfUnused(address);
  return undefined;
};

/** A layer has no more use for what `loadIfWanted` gave it. The last one to say so unloads it. */
export const letGo = (address: string): void => {
  const left = (users.get(address) ?? 0) - 1;
  if (left > 0) {
    users.set(address, left);
  } else {
    users.delete(address);
    void unloadIfUnused(address);
  }
};

export const isVideoAsset = (content: string): boolean => {
  return content.startsWith("data:video/") || VIDEO_EXT_REGEX.test(content);
};

export const getVideoAssetInstanceSrc = (
  content: string,
  instanceKey: string,
): string => {
  const cacheTag = encodeURIComponent(instanceKey);

  if (content.startsWith("data:")) {
    return `${content}#red-video-instance=${cacheTag}`;
  }

  try {
    const base =
      typeof window !== "undefined" ? window.location.href : "http://localhost";
    const url = new URL(content, base);
    url.searchParams.set("redVideoInstance", instanceKey);
    if (url.origin === "http://localhost" && !content.startsWith("http")) {
      return `${url.pathname}${url.search}${url.hash}`;
    }
    return url.toString();
  } catch {
    const hashIndex = content.indexOf("#");
    const hash = hashIndex >= 0 ? content.slice(hashIndex) : "";
    const path = hashIndex >= 0 ? content.slice(0, hashIndex) : content;
    const separator = path.includes("?") ? "&" : "?";
    return `${path}${separator}redVideoInstance=${cacheTag}${hash}`;
  }
};

export const freeAsset = (
  sceneStateId: string,
  key: string,
  layerId: number,
) => {
  const assetsMap = DataStore.getInstance().getStore(
    sceneStateId + ".assets",
  ) as Record<string, string>;
  const index = ASSETS_CLIENTS[key]!.indexOf(layerId);
  ASSETS_CLIENTS[key]!.splice(index, 1);

  console.log(key, layerId, ASSETS_CLIENTS[key]);
  if (ASSETS_CLIENTS[key]!.length === 0) {
    delete assetsMap[key];
    delete ASSETS_CLIENTS[key];
  }
  DataStore.getInstance().touch(sceneStateId + ".assets");
};

export const cacheAsset = (sceneStateId: string, content: string): string => {
  const assetsMap = DataStore.getInstance().getStore(
    sceneStateId + ".assets",
  ) as Record<string, string>;
  const key = md5(content);
  assetsMap[key] = content;

  DataStore.getInstance().touch(sceneStateId + ".assets");

  return key;
};

export const rebuildAssets = (
  sceneStateId: string,
  map: Record<string, string>,
) => {
  const assetsMap = DataStore.getInstance().getStore(
    sceneStateId + ".assets",
  ) as Record<string, string>;
  for (const key in map) {
    assetsMap[key] = map[key]!;
  }
  DataStore.getInstance().touch(sceneStateId + ".assets");
};
