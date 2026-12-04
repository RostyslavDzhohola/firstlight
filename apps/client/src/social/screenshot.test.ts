// @vitest-environment happy-dom

import { afterEach, expect, it, vi } from "vitest";
import { captureShot } from "./screenshot.ts";

afterEach(() => vi.restoreAllMocks());

it("sizes the screenshot from the drawing buffer after the forced draw", async () => {
  const grad = { addColorStop: vi.fn() };
  const drawImage = vi.fn();
  const out = {
    drawImage,
    fillRect: vi.fn(),
    fillText: vi.fn(),
    strokeRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    createLinearGradient: () => grad,
    getImageData: () => ({ data: new Uint8ClampedArray([100, 120, 100, 255]) }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(out as unknown as CanvasRenderingContext2D);
  const dimensions: number[][] = [];
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (this: HTMLCanvasElement, cb) {
    dimensions.push([this.width, this.height]);
    cb(new Blob([], { type: "image/png" }));
  });
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 1000;
  const result = await captureShot({
    canvas,
    render() {
      canvas.width = 2400;
      canvas.height = 1350;
    },
  }, { name: "Wanderer", level: 1, planet: "Portus" });

  expect(result.blank).toBe(false);
  expect(drawImage).toHaveBeenCalledWith(canvas, 0, 0, 1920, 1080);
  expect(dimensions).toEqual([[1920, 1080]]);
});
