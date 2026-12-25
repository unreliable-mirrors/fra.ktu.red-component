import {
  Sprite,
  Texture,
  Ticker,
  VideoSource,
  type Application,
} from "pixi.js";
import { getCount } from "../../helpers/ids.js";
import { DataStore, EventDispatcher } from "../../index.js";
import type { LayerState } from "../ilayer.js";
import { DisplayLayer, type DisplayLayerState } from "./display_layer.js";
import { GifSprite, type GifSource } from "pixi.js/gif";
import {
  getAsset,
  getVideoAssetInstanceSrc,
  isVideoAsset,
  letGo,
  loadIfWanted,
} from "../../helpers/assets.js";

export type VideoLayerState = DisplayLayerState & {
  panX: number;
  panY: number;
  scale: number;
  vFlip: boolean;
  hFlip: boolean;
  fillCanvas: boolean;
  rotation: number;
  imageHash: string;
  timeFrom: number;
  timeLength: number;
  speed: number;
};

export class VideoLayer extends DisplayLayer {
  declare _state: VideoLayerState;
  declare mainSprite: Sprite | GifSprite;
  videoElement?: HTMLVideoElement;
  content?: string;
  playingBefore: boolean = false;
  /** Changes with each choice of a picture, so that a load can tell whether its picture is still the chosen one. */
  private choice: number = 0;
  /** The address of the video that is shown. Pictures stay loaded, but a video would play on unseen. */
  private shownVideo?: string;
  private pendingPausedSeekTime?: number;
  private pausedSeekFlushInFlight: boolean = false;
  private pausedSeekStartTime?: number;

  private getResolvedSpeed(): number {
    const speed = Number(this.getFieldValue("speed"));
    return isFinite(speed) ? speed : 1;
  }

  static getDefaultState(sceneStateId: string): VideoLayerState {
    return {
      ...DisplayLayer.getDefaultState(sceneStateId),
      type: "video",
      name: "video_" + getCount(sceneStateId),
      panX: 0.5,
      panY: 0.5,
      scale: 1,
      vFlip: false,
      hFlip: false,
      fillCanvas: false,
      rotation: 0,
      imageHash: "",
      timeFrom: 0,
      timeLength: -1,
      speed: 1,
    };
  }

  constructor(sceneStateId: string, state: VideoLayerState, owner: string) {
    super(sceneStateId, state, owner);
    this.mainSprite = new Sprite();

    console.log("Constructed video layer with state", state);

    const application = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    application.stage.addChild(this.mainSprite);
  }

  tick(time: Ticker, loop: boolean): void {
    super.tick(time, loop);
    if (loop) {
      this.correctTime();
    }
    if (
      DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".playing",
      ) !== this.playingBefore ||
      !DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".playing",
      )
    ) {
      this.correctTime();
      this.playingBefore = DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".playing",
      );
    }
    if (this.overtime()) {
      this.correctTime();
    }
  }

  overtime(): boolean {
    let currentTime = 0;
    let duration = 0;
    if (
      this.mainSprite.texture &&
      this.mainSprite.texture.source instanceof VideoSource
    ) {
      const resource = this.mainSprite.texture.source.resource;

      currentTime = resource.currentTime;
      duration = resource.duration;
    } else if (this.mainSprite instanceof GifSprite) {
      const gif = this.mainSprite as GifSprite;
      currentTime = gif.currentFrame / GifSprite.defaultOptions.fps!;
      duration = gif.duration / 1000;
    } else {
      return false;
    }
    if (
      currentTime < this.getFieldValue("timeFrom") &&
      duration > this.getFieldValue("timeFrom")
    )
      return true;
    if (this.getFieldValue("timeLength") > 0) {
      return (
        currentTime >
        this.getFieldValue("timeLength") + this.getFieldValue("timeFrom")
      );
    }
    return false;
  }

  correctTime(): void {
    let timeLength = this.getFieldValue("timeLength");
    if (timeLength <= 0.1 || isNaN(timeLength)) {
      timeLength = 9999999;
    }
    const speed = this.getResolvedSpeed();
    const currentTime =
      (((DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".elapsedTime",
      ) /
        1000) *
        speed) %
        timeLength) +
      this.getFieldValue("timeFrom");
    if (
      this.mainSprite.texture &&
      this.mainSprite.texture.source instanceof VideoSource
    ) {
      const resource = this.mainSprite.texture.source.resource;

      if (
        !DataStore.getInstance().getStore(
          "instances." + this.sceneStateId + ".playing",
        )
      ) {
        resource.pause();
      } else {
        // It is interrupted if the video is paused or replaced before it starts.
        resource.play().catch(() => undefined);
      }

      if (resource.duration < currentTime) {
        if (this.getFieldValue("timeFrom") >= resource.duration) {
          this.seekVideoResource(resource, 0);
        } else {
          this.seekVideoResource(resource, this.getFieldValue("timeFrom"));
        }
      } else {
        this.seekVideoResource(resource, currentTime);
      }
    } else if (this.mainSprite instanceof GifSprite) {
      const gif = this.mainSprite as GifSprite;

      if (
        !DataStore.getInstance().getStore(
          "instances." + this.sceneStateId + ".playing",
        )
      ) {
        gif.stop();
      } else {
        gif.play();
      }

      if (gif.duration / 1000 < currentTime) {
        if (this.getFieldValue("timeFrom") >= gif.duration / 1000) {
          gif.currentFrame = 0;
        } else {
          gif.currentFrame = Math.floor(
            this.getFieldValue("timeFrom") * GifSprite.defaultOptions.fps!,
          );
        }
      } else {
        gif.currentFrame = Math.floor(
          currentTime * GifSprite.defaultOptions.fps!,
        );
      }
    }
  }

  private seekVideoResource(
    resource: HTMLVideoElement,
    targetTime: number,
  ): void {
    if (!isFinite(targetTime)) {
      return;
    }

    const duration = isFinite(resource.duration) ? resource.duration : Infinity;
    const clampedTarget = Math.max(0, Math.min(targetTime, duration));
    const current = resource.currentTime;
    if (Math.abs(current - clampedTarget) < 0.02) {
      return;
    }

    const isPlaying = !!DataStore.getInstance().getStore(
      "instances." + this.sceneStateId + ".playing",
    );
    if (isPlaying) {
      resource.currentTime = clampedTarget;
      return;
    }

    this.pendingPausedSeekTime = clampedTarget;
    resource.currentTime = clampedTarget;
    this.flushPausedSeekFrame(resource, clampedTarget);
  }

  private flushPausedSeekFrame(
    resource: HTMLVideoElement,
    targetTime: number,
  ): void {
    if (this.pausedSeekFlushInFlight) {
      return;
    }
    this.pausedSeekFlushInFlight = true;
    this.pausedSeekStartTime = performance.now();
    console.log(`[VideoLayer] Seek requested to ${targetTime.toFixed(3)}s`);

    const cleanup = () => {
      resource.removeEventListener("seeked", onSettled);
      resource.removeEventListener("loadeddata", onSettled);
      resource.removeEventListener("canplay", onSettled);
      this.pausedSeekFlushInFlight = false;
    };

    const onSettled = () => {
      const pending = this.pendingPausedSeekTime;
      const stillPaused = !DataStore.getInstance().getStore(
        "instances." + this.sceneStateId + ".playing",
      );
      const targetStillValid =
        pending !== undefined && Math.abs(pending - targetTime) < 0.02;

      if (!stillPaused || !targetStillValid) {
        cleanup();
        if (
          stillPaused &&
          pending !== undefined &&
          Math.abs(resource.currentTime - pending) >= 0.02
        ) {
          resource.currentTime = pending;
          this.flushPausedSeekFrame(resource, pending);
        }
        return;
      }

      // Some browsers only present the seeked frame after a decode tick.
      resource
        .play()
        .then(() => {
          resource.pause();
          const elapsed =
            this.pausedSeekStartTime !== undefined
              ? performance.now() - this.pausedSeekStartTime
              : -1;
          console.log(
            `[VideoLayer] Frame rendered successfully at ${resource.currentTime.toFixed(3)}s (${elapsed.toFixed(2)}ms elapsed)`,
          );
          cleanup();
        })
        .catch(() => {
          resource.pause();
          cleanup();
        });
    };

    resource.addEventListener("seeked", onSettled, { once: true });
    resource.addEventListener("loadeddata", onSettled, { once: true });
    resource.addEventListener("canplay", onSettled, { once: true });
  }

  private applyPlaybackSpeed(): void {
    const speed = this.getResolvedSpeed();
    if (
      this.mainSprite.texture &&
      this.mainSprite.texture.source instanceof VideoSource
    ) {
      const resource = this.mainSprite.texture.source.resource;
      const playbackRate = Math.max(0.1, speed);
      if (resource.playbackRate !== playbackRate) {
        resource.playbackRate = playbackRate;
      }
      return;
    }

    if (this.mainSprite instanceof GifSprite) {
      this.mainSprite.animationSpeed = speed;
    }
  }

  unbind(): void {
    super.unbind();
    this.letGoOfVideo();
  }

  /** Once its sprite is gone. */
  private letGoOfVideo(): void {
    if (this.shownVideo) {
      letGo(this.shownVideo);
      this.shownVideo = undefined;
      // It may never get to where it was sought, and the next video shouldn't wait for that.
      this.pausedSeekFlushInFlight = false;
    }
  }

  /** Puts another sprite where the one of this layer was, so that the layers keep their order. */
  private replaceSprite(sprite: Sprite | GifSprite): void {
    const stage = this.mainSprite.parent!;
    const position = stage.getChildIndex(this.mainSprite);
    this.mainSprite.destroy();
    this.mainSprite = sprite;
    stage.addChildAt(sprite, position);
    this.letGoOfVideo();
  }

  /** Loads the picture that was just chosen. Undefined if another was chosen, or the layer removed, in the meantime. */
  private loadChosen<Loaded>(address: string): Promise<Loaded | undefined> {
    const choice = ++this.choice;
    return loadIfWanted<Loaded>(
      address,
      () => choice === this.choice && !!this.mainSprite,
    );
  }

  innerRepaint() {
    const content =
      this._state.imageHash &&
      getAsset(this.sceneStateId, this._state.imageHash, this._state.id);
    if (content) {
      VideoSource.defaultOptions = {
        ...VideoSource.defaultOptions,
        loop: true,
        autoPlay:
          DataStore.getInstance().getStore(
            "instances." + this.sceneStateId + ".playing",
          ) || false,
      };

      if (this.content && this.content === content) {
        this.reposition();
        this.applyPlaybackSpeed();
      } else if (
        content.startsWith("data:image/gif;") ||
        content.indexOf(".gif") >= 0
      ) {
        this.loadChosen<GifSource>(content).then((tex) => {
          if (!tex) return;
          this.replaceSprite(
            new GifSprite({
              source: tex,
              animationSpeed: 1,
              loop: true,
              autoPlay:
                DataStore.getInstance().getStore(
                  "instances." + this.sceneStateId + ".playing",
                ) || false,
              onFrameChange: (_currentFrame: number) => {
                EventDispatcher.getInstance().dispatchEvent(
                  this.sceneStateId + ".layers.!" + this._state.id,
                  "frame",
                  { sprite: this.mainSprite },
                );
              },
            }),
          );
          this.reposition();
          this.applyPlaybackSpeed();
          this.reshader();
        });
      } else {
        const isVideo = isVideoAsset(content);
        const textureSrc = isVideo
          ? getVideoAssetInstanceSrc(
              content,
              `${this.sceneStateId}:${this._state.id}:${this._state.imageHash}`,
            )
          : content;
        this.loadChosen<Texture>(textureSrc).then((resolvedTexture) => {
          if (!resolvedTexture) return;
          this.replaceSprite(Sprite.from(resolvedTexture));
          this.shownVideo = isVideo ? textureSrc : undefined;
          this.reposition();
          this.applyPlaybackSpeed();
          this.reshader();
        });
      }
      this.content = content;
    } else if (this.content) {
      this.choice++;
      this.replaceSprite(new Sprite());
      this.content = undefined;
    }
  }
  reposition() {
    const application = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    this.mainSprite.anchor.set(0.5, 0.5);
    this.mainSprite.x = application.canvas.width * this.getFieldValue("panX");
    this.mainSprite.y = application.canvas.height * this.getFieldValue("panY");

    this.mainSprite.scale.x = 1;
    this.mainSprite.scale.y = 1;

    if (this.mainSprite.width > 0 && this.mainSprite.height > 0) {
      if (this.getFieldBoolean("fillCanvas")) {
        const imageAspect = this.mainSprite.width / this.mainSprite.height;
        const canvasAspect =
          application.canvas.width / application.canvas.height;
        if (imageAspect > canvasAspect) {
          this.mainSprite.height =
            application.canvas.height * this.getFieldValue("scale");
          this.mainSprite.scale.x = this.mainSprite.scale.y;
        } else {
          this.mainSprite.width =
            application.canvas.width * this.getFieldValue("scale");
          this.mainSprite.scale.y = this.mainSprite.scale.x;
        }
      } else if (this.mainSprite.width < this.mainSprite.height) {
        this.mainSprite.width =
          application.canvas.width * this.getFieldValue("scale");
        this.mainSprite.scale.y = this.mainSprite.scale.x;
      } else {
        this.mainSprite.height =
          application.canvas.height * this.getFieldValue("scale");
        this.mainSprite.scale.x = this.mainSprite.scale.y;
      }
    }

    this.mainSprite.scale.x *= this.getFieldValue("hFlip") ? -1 : 1;
    this.mainSprite.scale.y *= this.getFieldValue("vFlip") ? -1 : 1;

    this.mainSprite.rotation = this.getFieldValue("rotation");

    this.mainSprite.visible = this.getFieldBoolean("visible");
  }
}
