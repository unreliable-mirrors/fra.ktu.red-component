import {
  type Filter,
  type FilterSystem,
  Matrix,
  type Texture,
  type TextureSource,
  type UniformData,
} from "pixi.js";
import { getCount } from "../../../helpers/ids.js";
import { createKeptTexture, type ResultStep } from "../../../helpers/last_result.js";
import { LastResultShader } from "../last_result_shader.js";
import { findLayer, readOtherLayer } from "../other_layer_shader.js";
import { ShaderLayer, type ShaderLayerState } from "../shader_layer.js";
import coarse from "./coarse.frag?raw";
import drag from "./drag.frag?raw";
import fine from "./fine.frag?raw";
import guide from "./guide.frag?raw";
import movement from "./movement.frag?raw";
import rest from "./rest.frag?raw";
import result from "./result.frag?raw";

export type DatamoshShaderState = ShaderLayerState & {
  /** The layer whose movement drags the picture along. Without one, that is the movement of the picture itself. */
  movementLayerId?: number;
  /** How wide and high the blocks are that move together, in pixels, from 4 to 128. */
  blockSize: number;
  /** How far the movement drags. At 1 as far as it goes, and above that further. */
  strength: number;
  /** How much of the true picture returns in each step of 1/30 second, from 0 to 1. At 0 it never does. */
  healing: number;
  /** What moves by fewer pixels than this in a step stands still. */
  threshold: number;
};

const LEAST_BLOCK = 4;
const MOST_BLOCK = 128;
/** What is compared is at least as large, as a few pixels alone are found in many places. */
const LEAST_WINDOW = 12;
/** So many places across are compared, and fewer in small blocks, as there are more of those. */
const MOST_SAMPLES = 8;
const LEAST_SAMPLES = 4;
/** Also in the shaders: how large the cells are for a first look. */
const CELL = 32;
/** The picture in which the movement is looked for is so many times smaller. */
const GUIDE_PIXEL = 2;
/** Of smaller ones. Its sides are multiples of what the smallest needs, so that each is exactly half of the one before. */
const GUIDE_LEVELS = 5;

const between = (least: number, value: number, most: number): number =>
  Math.min(Math.max(value || 0, least), most);

type Uniforms = {
  uFromOther: number;
  uOtherMatrix: Matrix;
  uOtherTint: Float32Array;
  uBlock: number;
  uWindow: number;
  uSamples: number;
  uLevel: number;
  uCells: number[];
  uThreshold: number;
  uStrength: number;
  uMoves: number;
  uHasRest: number;
  uKnown: number;
  uHealing: number;
  uStep: number;
};

export class DatamoshShader extends LastResultShader {
  declare _state: DatamoshShaderState;
  private guide!: Filter;
  private coarse!: Filter;
  private fine!: Filter;
  private rest!: Filter;
  private result!: Filter;

  static getDefaultState(sceneStateId: string): DatamoshShaderState {
    return {
      ...ShaderLayer.getDefaultState(sceneStateId),
      type: "datamosh",
      name: "datamosh_" + getCount(sceneStateId),
      blockSize: 16,
      strength: 1,
      healing: 0.005,
      threshold: 0.5,
    };
  }

  buildShader(): void {
    super.buildShader();
    const guides = ["uGuide", "uEarlierGuide"];
    const drags = ["uMovement", "uEarlierRest"];
    this.guide = this.createPass(movement + guide, ["uMoving"]);
    this.coarse = this.createPass(movement + coarse, guides);
    this.fine = this.createPass(movement + fine, [...guides, "uCoarse"]);
    this.rest = this.createPass(movement + drag + rest, drags);
    this.result = this.createPass(movement + drag + result, [...drags, "uEarlier"]);
  }

  setupUniformValues(): { [key: string]: UniformData } {
    return {
      ...super.setupUniformValues(),
      uFromOther: { value: 0, type: "i32" },
      uOtherMatrix: { value: new Matrix(), type: "mat3x3<f32>" },
      uOtherTint: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" },
      uBlock: { value: 1, type: "f32" },
      uWindow: { value: 1, type: "f32" },
      uSamples: { value: 1, type: "i32" },
      uLevel: { value: 0, type: "f32" },
      uCells: { value: [1, 1], type: "vec2<f32>" },
      uThreshold: { value: 0, type: "f32" },
      uStrength: { value: 1, type: "f32" },
      uMoves: { value: 0, type: "i32" },
      uHasRest: { value: 0, type: "i32" },
      uKnown: { value: 0, type: "i32" },
      uHealing: { value: 0, type: "f32" },
      uStep: { value: 0, type: "i32" },
    };
  }

  /** A signal can give any number. */
  private getBlock(): number {
    return between(LEAST_BLOCK, Math.round(this.getFieldValue("blockSize")), MOST_BLOCK);
  }

  private inScene(cell: number): [across: number, down: number] {
    const [width, height] = this.getSceneSize();
    return [Math.ceil(width / cell), Math.ceil(height / cell)];
  }

  protected drawResult(
    filterManager: FilterSystem,
    input: Texture,
    step: ResultStep,
    result: Texture,
    earlier: Texture | undefined,
  ): void {
    const uniforms = this.uniforms.uniforms as Uniforms;
    const { notes, earlierNotes } = step;
    const block = this.getBlock();
    const inBlocks = this.inScene(block);
    // Large enough for blocks of any size.
    const createForBlocks = () => createKeptTexture(...this.inScene(LEAST_BLOCK));

    const guide = this.drawGuide(filterManager, input, step);
    const movement = step.shared("movement", createForBlocks);
    const earlierGuide = notes.guide === earlierNotes.guide ? step.earlier("guide") : undefined;
    if (earlierGuide) {
      const guides = { uGuide: guide.source, uEarlierGuide: earlierGuide.source };
      this.findMovement(filterManager, input, step, block, guides, movement);
    }

    notes.block = block;
    const earlierRest = earlierNotes.block === block ? step.earlier("rest") : undefined;
    uniforms.uBlock = block;
    uniforms.uStrength = this.getFieldValue("strength") || 0;
    uniforms.uMoves = earlierGuide ? 1 : 0;
    uniforms.uHasRest = earlierRest ? 1 : 0;
    uniforms.uKnown = earlier ? 1 : 0;
    uniforms.uStep = step.step;
    // As much as if each of the steps had been drawn.
    uniforms.uHealing = 1 - (1 - between(0, this.getFieldValue("healing"), 1)) ** step.steps;
    const drags = { uMovement: movement.source, uEarlierRest: earlierRest?.source };
    this.drawPass(
      filterManager,
      this.rest,
      input,
      step.now("rest", createForBlocks),
      drags,
      inBlocks,
    );
    this.drawPass(filterManager, this.result, input, result, {
      ...drags,
      uEarlier: earlier?.source,
    });
  }

  /** The picture whose movement counts, in which that is looked for, and smaller ones of it. */
  private drawGuide(filterManager: FilterSystem, input: Texture, step: ResultStep): Texture {
    const uniforms = this.uniforms.uniforms as Uniforms;
    // If the layer was removed, the picture's own movement counts again.
    const other = findLayer(this.sceneStateId, this.getFieldValue("movementLayerId"));
    uniforms.uFromOther = other ? 1 : 0;
    const moving = readOtherLayer(
      filterManager,
      other,
      uniforms.uOtherMatrix,
      uniforms.uOtherTint,
    );
    const inSmallest = 2 ** GUIDE_LEVELS;
    const [width, height] = this.inScene(GUIDE_PIXEL * inSmallest);
    const guide = step.now("guide", () =>
      createKeptTexture(width * inSmallest, height * inSmallest, {
        scaleMode: "linear",
        mipmapFilter: "nearest",
        autoGenerateMipmaps: true,
      }),
    );
    this.drawPass(filterManager, this.guide, input, guide, { uMoving: moving });
    guide.source.updateMipmaps();
    step.notes.guide = other?.id;
    return guide;
  }

  /** Where each block was in the step before. */
  private findMovement(
    filterManager: FilterSystem,
    input: Texture,
    step: ResultStep,
    block: number,
    guides: { uGuide: TextureSource; uEarlierGuide: TextureSource },
    movement: Texture,
  ): void {
    const uniforms = this.uniforms.uniforms as Uniforms;
    const window = Math.max(block, LEAST_WINDOW);
    const samples = between(LEAST_SAMPLES, Math.floor(block / GUIDE_PIXEL), MOST_SAMPLES);
    uniforms.uBlock = block;
    uniforms.uWindow = window;
    uniforms.uSamples = samples;
    uniforms.uLevel = Math.max(0, Math.floor(Math.log2(window / samples / GUIDE_PIXEL)));
    uniforms.uCells = this.inScene(CELL);
    uniforms.uThreshold = Math.max(0, this.getFieldValue("threshold") || 0);

    const cells = step.shared("cells", () => createKeptTexture(...this.inScene(CELL)));
    this.drawPass(filterManager, this.coarse, input, cells, guides);
    this.drawPass(
      filterManager,
      this.fine,
      input,
      movement,
      { ...guides, uCoarse: cells.source },
      this.inScene(block),
    );
  }
}
