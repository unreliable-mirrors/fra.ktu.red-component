import { Sprite, Texture, type Application } from "pixi.js";
import { getCount } from "../../helpers/ids.js";
import { DataStore } from "../../index.js";
import { DisplayLayer, type DisplayLayerState } from "./display_layer.js";

export type CameraLayerState = DisplayLayerState & {
  panX: number;
  panY: number;
  scale: number;
  vFlip: boolean;
  hFlip: boolean;
  fillCanvas: boolean;
  rotation: number;
  cameraId: string;
};

const isRefusal = (error: unknown): boolean =>
  error instanceof DOMException &&
  ["NotAllowedError", "SecurityError"].includes(error.name);

export class CameraLayer extends DisplayLayer {
  declare _state: CameraLayerState;
  declare mainSprite: Sprite;

  private stream?: MediaStream;
  private videoElement?: HTMLVideoElement;
  /** What was chosen when a camera was last started, whether that runs, is still starting or failed. */
  private triedCameraId?: string;
  private isStarting: boolean = false;
  private isRefused: boolean = false;
  /** Kept while access is refused, as it tells when it is given. */
  private access?: PermissionStatus;

  static getDefaultState(sceneStateId: string): CameraLayerState {
    return {
      ...DisplayLayer.getDefaultState(sceneStateId),
      type: "camera",
      name: "camera_" + getCount(sceneStateId),
      panX: 0.5,
      panY: 0.5,
      scale: 1,
      vFlip: false,
      hFlip: false,
      fillCanvas: false,
      rotation: 0,
      cameraId: "",
    };
  }

  constructor(sceneStateId: string, state: CameraLayerState, owner: string) {
    super(sceneStateId, state, owner);
    this.mainSprite = new Sprite();

    const application = DataStore.getInstance().getStore(
      "application",
    ) as Application;
    application.stage.addChild(this.mainSprite);
    navigator.mediaDevices?.addEventListener?.(
      "devicechange",
      this.handleDeviceChange,
    );
  }

  innerRepaint(): void {
    this.followChoice();
    this.reposition();
  }

  unbind(): void {
    super.unbind();
    navigator.mediaDevices?.removeEventListener?.(
      "devicechange",
      this.handleDeviceChange,
    );
    this.stopCameraStream();
  }

  /** Empty if the browser is to choose. */
  private get chosenCameraId(): string {
    const { cameraId } = this._state;
    return !cameraId || cameraId === "default" ? "" : cameraId;
  }

  /** Not always the chosen one: that may not be connected. */
  private get runningCameraId(): string | undefined {
    return this.stream?.active
      ? this.stream.getVideoTracks()[0]?.getSettings().deviceId
      : undefined;
  }

  /** Starts the chosen camera, once: what fails isn't tried again at every repaint, as the browser may ask the user. */
  private followChoice(): void {
    const id = this.chosenCameraId;
    if (this.isStarting || id === this.triedCameraId) {
      return;
    }
    if (id && id === this.runningCameraId) {
      this.triedCameraId = id;
      return;
    }
    void this.startCamera(id);
  }

  private async startCamera(id: string): Promise<void> {
    this.triedCameraId = id;
    this.isRefused = false;
    this.access = undefined;
    this.stopCameraStream();
    if (!navigator.mediaDevices?.getUserMedia) {
      console.warn("[CameraLayer] Media devices are not available");
      return;
    }

    this.isStarting = true;
    try {
      await this.showStream(await this.openStream(id), id);
    } catch (error) {
      console.error("[CameraLayer] Failed to initialize camera", error);
      if (isRefusal(error)) {
        this.isRefused = true;
        await this.awaitAccess();
      }
    }
    this.isStarting = false;
    // Another camera was chosen while this one started.
    if (this.mainSprite) {
      this.followChoice();
    }
  }

  /** Of the camera with this id, or of any other if that can't be used. The scene keeps what was chosen. */
  private async openStream(id: string): Promise<MediaStream> {
    if (id) {
      try {
        return await navigator.mediaDevices.getUserMedia({
          video: { deviceId: { exact: id } },
          audio: false,
        });
      } catch (error) {
        if (isRefusal(error)) {
          throw error;
        }
      }
    }
    return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
  }

  private async showStream(stream: MediaStream, id: string): Promise<void> {
    const videoElement = document.createElement("video");
    videoElement.autoplay = true;
    videoElement.muted = true;
    videoElement.playsInline = true;
    videoElement.srcObject = stream;
    await videoElement.play().catch(() => undefined);

    if (!this.mainSprite || this.chosenCameraId !== id) {
      videoElement.srcObject = null;
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return;
    }

    this.stream = stream;
    this.videoElement = videoElement;
    this.mainSprite.texture = Texture.from(videoElement);
    // When it is unplugged, not when this stops it.
    stream
      .getVideoTracks()[0]
      ?.addEventListener("ended", this.handleDeviceChange);
    this.reposition();
  }

  private async awaitAccess(): Promise<void> {
    // Not every browser can tell.
    const access = await navigator.permissions
      ?.query({ name: "camera" as PermissionName })
      .catch(() => undefined);
    if (!access) {
      return;
    }
    this.access = access;
    access.onchange = () => {
      if (
        access.state === "granted" &&
        access === this.access &&
        this.mainSprite
      ) {
        void this.startCamera(this.chosenCameraId);
      }
    };
  }

  /** The chosen camera may be there now, or the one that ran may be gone. */
  private handleDeviceChange = async (): Promise<void> => {
    const id = this.triedCameraId;
    const isRunning = !!this.stream?.active;
    if (
      id === undefined ||
      this.isRefused ||
      (isRunning && (!id || id === this.runningCameraId))
    ) {
      return;
    }
    const devices = await navigator.mediaDevices
      .enumerateDevices()
      .catch(() => []);
    const isUseful = devices.some(
      ({ kind, deviceId }) =>
        kind === "videoinput" && (!isRunning || deviceId === id),
    );
    if (
      isUseful &&
      this.mainSprite &&
      !this.isStarting &&
      id === this.triedCameraId
    ) {
      void this.startCamera(id);
    }
  };

  private stopCameraStream(): void {
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.srcObject = null;
      this.videoElement = undefined;
    }
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = undefined;
    }
  }

  private reposition(): void {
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
