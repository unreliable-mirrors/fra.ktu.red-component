import {
  type Application,
  Container,
  Mesh,
  PlaneGeometry,
  RenderTexture,
  Shader,
  type TEXTURE_FORMATS,
  Texture,
  UniformGroup,
} from "pixi.js";

/**
 * What the editor does with each drawing of a scene (its `helpers/trails.ts`, ADR 0007 to 0009), without all that is
 * there for editing: one drawing for each step, in floats, and the same formulas and blending. Trails are the editor's, so
 * this is only for looking whether a graphics card is exact enough for them.
 */
const VERTEX = `#version 300 es
in vec2 aPosition;
out vec2 vPosition;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;

void main() {
  mat3 matrix = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((matrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
  vPosition = aPosition;
}`;

const DRAWING = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 vPosition;
out vec4 finalColor;
uniform sampler2D uDrawing;
uniform sampler2D uKept;
uniform float uFade;

vec4 drawingAt(ivec2 place) {
  vec4 drawing = texelFetch(uDrawing, place, 0);
  drawing = mix(drawing, vec4(0.0), isnan(drawing));
  float alpha = clamp(drawing.a, 0.0, 1.0);
  return vec4(clamp(drawing.rgb, 0.0, alpha), alpha);
}
`;

const PICTURE = `${DRAWING}
void main() {
  ivec2 place = ivec2(vPosition);
  vec4 drawing = drawingAt(place);
  finalColor = drawing + texelFetch(uKept, place, 0) * (1.0 - drawing.a) * (1.0 - uFade);
}`;

const STEP = `${DRAWING}
void main() {
  finalColor = drawingAt(ivec2(vPosition));
}`;

const LOSS = `${DRAWING}
void main() {
  float alpha = drawingAt(ivec2(vPosition)).a;
  finalColor = vec4(0.0, 0.0, 0.0, alpha + uFade * (1.0 - alpha));
}`;

export class Trails {
  private readonly kept: RenderTexture;
  private readonly drawing: RenderTexture;
  private readonly picture: Container;
  private readonly step: Container;
  private isEmpty = true;

  constructor(
    private readonly application: Application,
    private readonly fade: number,
  ) {
    this.kept = this.createTexture("rgba32float");
    this.drawing = this.createTexture("rgba16float");
    const picture = this.createLayer(PICTURE, "none");
    const loss = this.createLayer(LOSS, "erase");
    loss.visible = fade > 0;
    this.picture = new Container();
    this.picture.addChild(picture);
    this.step = new Container();
    this.step.addChild(
      loss,
      this.createLayer(STEP, fade > 0 ? "add" : "normal"),
    );
  }

  /** The scene as it stands, over the drawings before, on the canvas too. */
  addDrawing(): void {
    const { renderer, stage } = this.application;
    if (!this.isEmpty) {
      renderer.render({ container: this.step, target: this.kept, clear: false });
    }
    this.isEmpty = false;
    renderer.render({
      container: stage,
      target: this.drawing,
      clear: true,
      clearColor: [0, 0, 0, 0],
    });
    renderer.render({ container: this.picture, clear: true });
  }

  /** With its transparency. */
  read(): Uint8ClampedArray {
    const { renderer } = this.application;
    const texture = this.createTexture("rgba8unorm");
    renderer.render({
      container: this.picture,
      target: texture,
      clear: true,
      clearColor: [0, 0, 0, 0],
    });
    const { pixels } = renderer.extract.pixels(texture);
    texture.destroy(true);
    return pixels;
  }

  destroy(): void {
    this.picture.destroy({ children: true });
    this.step.destroy({ children: true });
    this.kept.destroy(true);
    this.drawing.destroy(true);
  }

  private createTexture(format: TEXTURE_FORMATS): RenderTexture {
    const { renderer } = this.application;
    const { width, height } = renderer;
    const { gl } = renderer as unknown as { gl: WebGL2RenderingContext };
    if (
      !gl.getExtension("EXT_color_buffer_float") ||
      !gl.getExtension("EXT_float_blend")
    ) {
      throw new Error("This graphics card can't blend in floats");
    }
    const texture = RenderTexture.create({
      width,
      height,
      format,
      scaleMode: "nearest",
    });
    renderer.render({
      container: new Container(),
      target: texture,
      clear: true,
      clearColor: [0, 0, 0, 0],
    });
    return texture;
  }

  private createLayer(
    fragment: string,
    blendMode: "none" | "erase" | "add" | "normal",
  ): Mesh<PlaneGeometry, Shader> {
    const { width, height } = this.application.renderer;
    // Only what the shader reads: one can't write to a texture that it has.
    const readsKept = fragment === PICTURE;
    const layer = new Mesh({
      geometry: new PlaneGeometry({
        width,
        height,
        verticesX: 2,
        verticesY: 2,
      }),
      shader: Shader.from({
        gl: { vertex: VERTEX, fragment },
        resources: {
          uDrawing: this.drawing.source,
          uKept: readsKept ? this.kept.source : Texture.EMPTY.source,
          values: new UniformGroup({ uFade: { value: this.fade, type: "f32" } }),
        },
      }),
    });
    layer.blendMode = blendMode;
    return layer;
  }
}
