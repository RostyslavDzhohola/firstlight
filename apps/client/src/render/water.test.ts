import { describe, expect, it } from "vitest";
import { mergeWaterPatches } from "./water.ts";

describe("mergeWaterPatches", () => {
  it("returns null for empty input or patches with no indices", () => {
    expect(mergeWaterPatches([])).toBeNull();
    expect(mergeWaterPatches([{ positions: new Float32Array(0), depth: new Float32Array(0), indices: new Uint16Array(0) }])).toBeNull();
  });

  it("concatenates positions, depth, and offset indices across patches", () => {
    const a = {
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
      depth: new Float32Array([0.5, 1.0, 1.5]),
      indices: new Uint16Array([0, 1, 2]),
    };
    const b = {
      positions: new Float32Array([10, 0, 0, 11, 0, 0, 10, 1, 0]),
      depth: new Float32Array([2.0, 2.5, 3.0]),
      indices: new Uint16Array([0, 2, 1]),
    };
    const geo = mergeWaterPatches([a, b])!;
    expect(geo).not.toBeNull();
    expect([...geo.getAttribute("position").array]).toEqual([0, 0, 0, 1, 0, 0, 0, 1, 0, 10, 0, 0, 11, 0, 0, 10, 1, 0]);
    expect([...geo.getAttribute("depth").array]).toEqual([0.5, 1.0, 1.5, 2.0, 2.5, 3.0]);
    expect([...geo.getIndex()!.array]).toEqual([0, 1, 2, 3, 5, 4]);
    expect(geo.getIndex()!.array).toBeInstanceOf(Uint16Array);
    expect(geo.boundingSphere).not.toBeNull();
    geo.dispose();
  });

  it("uses Uint32Array indices when merged vertex count exceeds 65535", () => {
    const v = 40_000;
    const patch = {
      positions: new Float32Array(v * 3),
      depth: new Float32Array(v),
      indices: new Uint16Array([0, 1, 2]),
    };
    const geo = mergeWaterPatches([patch, patch])!;
    expect(geo.getIndex()!.array).toBeInstanceOf(Uint32Array);
    expect([...geo.getIndex()!.array]).toEqual([0, 1, 2, 40_000, 40_001, 40_002]);
    geo.dispose();
  });
});
