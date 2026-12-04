import type { GpuSampleSource } from "./timing.ts";

// The one owner of the 3D canvas's drawing-buffer size (D-view-3). Assigning a canvas's width or height
// clears its drawing buffer, even to the same value. The resolution ladder used to resize from
// afterFrame, after the frame was drawn in the same animation frame: Chrome then presented the cleared
// canvas (alpha: the page background, #05070a) under an intact HUD, one blank world frame per step.
//
// Every size request (ladder step, window resize or fullscreen change, settings, tier, render scale)
// only records that the size is pending. A draw applies it first, then draws: the frame's own
// render, the warm-up and probe frames, and the warm-up's scene-pass probe all draw through draw().
// Applying is skipped when the physical size is unchanged; the camera aspect follows in the same step.
//
// Pure (no three, no DOM): renderer.ts passes three's renderer and the camera; tests pass fakes.

/** The part of three's Renderer that sets the size: logical size × pixel ratio, one canvas assignment. */
export interface SizeTarget {
  setDrawingBufferSize(width: number, height: number, pixelRatio: number): void;
}

export interface AspectCamera {
  aspect: number;
  updateProjectionMatrix(): void;
}

/** The size wanted now: CSS pixels of the window and the effective pixel ratio. */
export interface Viewport {
  width: number;
  height: number;
  pixelRatio: number;
}

export interface PixelRatioInput {
  width: number;
  height: number;
  dpr: number;
  dprCap: number;
  renderScale: number;
  /** Tier internal pixel cap (ignored for explicit URL/F3 overrides, or <= 0). */
  maxPixels: number;
  ladderScale: number;
  /** Absolute scale selected by URL or F3. */
  explicitScale?: number;
  /** Absolute scale selected on the capped Settings slider. */
  settingsScale?: number;
}

/**
 * Effective canvas pixel ratio for a window of `width × height` CSS pixels (#87, #49):
 * `min(dpr, min(dpr, dprCap) * renderScale)`, capped to `maxPixels` on the tier's default scale so
 * large Retina/4K windows stay within the tier's fill budget while DOM text/HUD keep native DPR.
 * The resolution ladder multiplies after the cap so every down-step shrinks the drawing buffer.
 */
export function effectivePixelRatio(i: PixelRatioInput): number {
  const dpr = i.dpr > 0 ? i.dpr : 1;
  const tierDpr = Math.min(dpr, i.dprCap);
  if (i.explicitScale !== undefined) return Math.min(dpr, tierDpr * i.explicitScale * i.ladderScale);
  const cap = i.maxPixels > 0 && i.width > 0 && i.height > 0
    ? Math.min(dpr, Math.sqrt(i.maxPixels / (i.width * i.height)))
    : dpr;
  const baseline = Math.min(cap, tierDpr * i.renderScale);
  const slider = (i.settingsScale ?? i.renderScale) / i.renderScale;
  return Math.min(cap, baseline * slider) * i.ladderScale;
}

export class FrameSize {
  private pending = true;
  /** Physical drawing-buffer size last applied (null: never). */
  private applied: { w: number; h: number } | null = null;

  constructor(
    private readonly target: SizeTarget,
    private readonly camera: AspectCamera,
    private readonly wanted: () => Viewport,
  ) {}

  /** Ask for the size to be re-read; it is applied right before the next draw. Never touches the canvas. */
  request(): void {
    this.pending = true;
  }

  /** Draw through the owner: the pending size first, then `fn`. */
  draw<T>(fn: () => T): T {
    this.apply();
    return fn();
  }

  /**
   * Apply a pending size now. Only right before drawing (draw() does it) or before anything was ever
   * drawn: applying after a draw in the same task clears that frame.
   */
  apply(): void {
    if (!this.pending) return;
    const { width, height, pixelRatio } = this.wanted();
    const w = Math.floor(width * pixelRatio);
    const h = Math.floor(height * pixelRatio);
    // Half-resolution post targets need at least one pixel on each axis. Keep the resize pending.
    if (!(width > 0 && height > 0 && pixelRatio > 0 && w >= 2 && h >= 2)) return;
    this.pending = false;
    const aspect = width / height;
    if (this.camera.aspect !== aspect) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }
    if (this.applied && this.applied.w === w && this.applied.h === h) return;
    this.target.setDrawingBufferSize(width, height, pixelRatio);
    this.applied = { w, h };
  }
}

/** What the frame path needs (createRenderer passes three's renderer, the camera, window, its ladder and GPU timer). */
export interface FramePathDeps {
  target: SizeTarget;
  camera: AspectCamera;
  /** The size wanted now: the window's CSS size at the effective pixel ratio (ctx.pixelRatio()). */
  viewport: () => Viewport;
  /** Draw a frame (the post pipeline). */
  draw: () => void;
  ladder: { onChange: (() => void) | null; sample(now: number, frameMs: number, gpuSamples: readonly number[] | null, targetMs: number, source?: GpuSampleSource): void };
  gpu: { frame(): void; takeSamples(): number[]; takeLadderSamples?(): number[]; ladderSampleSource?: GpuSampleSource; resetLadderSamples?(): void };
  /** The tier's GPU frame budget, for the ladder. */
  targetMs: () => number;
  /** Where the window's resize events come from (fullscreen changes resize the window too). */
  events: { addEventListener(type: "resize", fn: () => void): void };
}

export interface FramePath {
  /** Ask for the size to follow the window and pixel ratio (applied right before the next draw). */
  resize(): void;
  /** Draw a frame: the pending size first. */
  render(): void;
  /** A manual draw (the warm-up's scene-pass probe): the pending size first. */
  drawWith<T>(fn: () => T): T;
  /** Per-frame bookkeeping after the draw: GPU timer and ladder (a ladder step only asks). */
  afterFrame(now: number, frameMs: number): void;
}

/**
 * The render context's drawing path (renderer.ts createRenderer uses it as is): sizes the canvas once
 * now (nothing is drawn yet), then ladder steps and window resizes only ask for a size and every
 * draw applies it first.
 */
export function createFramePath(d: FramePathDeps): FramePath {
  const size = new FrameSize(d.target, d.camera, d.viewport);
  const path: FramePath = {
    resize: () => size.request(),
    render: () => size.draw(d.draw),
    drawWith: (fn) => size.draw(fn),
    afterFrame(now, frameMs) {
      d.gpu.frame();
      d.ladder.sample(now, frameMs, d.gpu.takeLadderSamples ? d.gpu.takeLadderSamples() : d.gpu.takeSamples(), d.targetMs(), d.gpu.ladderSampleSource);
    },
  };
  d.ladder.onChange = () => {
    d.gpu.resetLadderSamples?.();
    path.resize();
  };
  d.events.addEventListener("resize", () => path.resize());
  size.apply();
  return path;
}
