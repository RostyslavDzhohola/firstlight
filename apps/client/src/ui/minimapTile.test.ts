import { describe, expect, it } from "vitest";
import { FOG_REVEAL, FOG_STEP } from "./mapFog.ts";
import { offsetDir } from "./mapView.ts";
import { minimapRange } from "./minimapLayout.ts";
import { FOG_TILE_MS, tileStride, tileWanted, type TileState } from "./minimapTile.ts";
import type { V3 } from "../social/compassMath.ts";

const R = 520;
const range = minimapRange("arcadia");
const here: V3 = [0, 0, 1];
const walked = (m: number) => offsetDir(here, m, 0, R);
const state = (over: Partial<TileState> = {}): TileState => ({ tileFog: 0, fogRev: 0, pending: null, askedAt: 0, retryAt: 0, fails: 0, ...over });
const shown = { c: here, baked: 6 };

describe("minimap tile requests", () => {
  it("walks no further on one tile than keeps the minimap's disc inside the lifted ground", () => {
    for (const body of ["arcadia", "portus"] as const) {
      const r = minimapRange(body);
      const stride = tileStride(r);
      expect(stride).toBeGreaterThanOrEqual(12);
      expect(stride).toBeLessThanOrEqual(r * 1.5 * 0.25);
      if (body === "arcadia") expect(stride + r + FOG_STEP).toBeLessThan(FOG_REVEAL);
    }
  });

  it("asks once for a missing tile, not every frame while it is on its way", () => {
    const ts = state({ tileFog: -1 });
    expect(tileWanted(ts, null, here, 6, range, R, 0)).toBe(true);
    ts.pending = { c: here, fog: 0 };
    expect(tileWanted(ts, null, here, 6, range, R, 16)).toBe(false);
    expect(tileWanted(ts, null, walked(5), 6, range, R, 32)).toBe(false);
    // Walked on from where it was asked for: the newer view is worth queueing.
    expect(tileWanted(ts, null, walked(tileStride(range) + 2), 6, range, R, 48)).toBe(true);
  });

  it("replaces a tile after a walk, and one drawn before the bake finished", () => {
    const ts = state();
    expect(tileWanted(ts, shown, walked(5), 6, range, R, 9999)).toBe(false);
    expect(tileWanted(ts, shown, walked(tileStride(range) + 1), 6, range, R, 9999)).toBe(true);
    expect(tileWanted(ts, { c: here, baked: 3 }, here, 3, range, R, 9999)).toBe(false);
    expect(tileWanted(ts, { c: here, baked: 3 }, here, 4, range, R, 9999)).toBe(true);
  });

  it("follows the fog at most every two seconds, and keeps a lift that came while a tile was on its way", () => {
    const ts = state({ askedAt: 1000 });
    ts.fogRev++; // lifted somewhere as you walk
    expect(tileWanted(ts, shown, here, 6, range, R, 1400)).toBe(false);
    expect(tileWanted(ts, shown, here, 6, range, R, 1000 + FOG_TILE_MS)).toBe(true);
    // Asked with revision 1; revision 2 arrives before the reply. The reply records 1, so 2 is still owed.
    ts.pending = { c: here, fog: ts.fogRev };
    ts.askedAt = 3000;
    ts.fogRev++;
    ts.tileFog = ts.pending.fog;
    ts.pending = null;
    expect(tileWanted(ts, shown, here, 6, range, R, 3100)).toBe(false);
    expect(tileWanted(ts, shown, here, 6, range, R, 3000 + FOG_TILE_MS)).toBe(true);
    ts.tileFog = ts.fogRev;
    expect(tileWanted(ts, shown, here, 6, range, R, 99999)).toBe(false);
  });

  it("waits out the pause after an empty reply", () => {
    const ts = state({ tileFog: -1, retryAt: 500 });
    expect(tileWanted(ts, null, here, 6, range, R, 499)).toBe(false);
    expect(tileWanted(ts, null, here, 6, range, R, 500)).toBe(true);
  });
});
