// When the minimap asks the map atlas worker for a new ground tile (pure). One request at a time:
// while one is on its way, another goes out only when you have walked on from where it was asked
// for. A shown tile is replaced after a short walk, when more of the atlas is baked than it was
// drawn from, and (at most every FOG_TILE_MS) when the fog has lifted since it was asked for.

import type { V3 } from "../social/compassMath.ts";
import { FOG_REVEAL, FOG_STEP } from "./mapFog.ts";

/** The tile covers this much more than the minimap's radius, so it can scroll before a refresh. */
export const TILE_OVER = 1.5;
/** A tile drawn before the newest fog is replaced no sooner than this after the last request. */
export const FOG_TILE_MS = 2000;

export interface TileState {
  /** Fog revision the shown tile was asked with (-1: none shown). */
  tileFog: number;
  /** Newest fog revision of this body. */
  fogRev: number;
  /** The request on its way: where it is centred and its fog revision. */
  pending: { c: V3; fog: number } | null;
  askedAt: number;
  /** After a request that came back empty: nothing is asked before this time. */
  retryAt: number;
  fails: number;
}

/**
 * How far (m) you walk before the tile is drawn again: a quarter of its half-width, and no further
 * than keeps the minimap's disc inside the ground lifted round the tile's centre, which is within
 * FOG_STEP of a lifted disc's (so the veiled rim
 * of an old tile never slides into view between fog refreshes).
 */
export function tileStride(range: number): number {
  return Math.min(range * TILE_OVER * 0.25, Math.max(12, FOG_REVEAL - range - FOG_STEP - 2));
}

const metres = (a: V3, b: V3, radius: number) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * radius;

/**
 * Should a tile centred on `me` be asked for now? `shown` is the tile on screen (its centre and the
 * faces it was drawn from), or null when there is none for this body and scale.
 */
export function tileWanted(ts: TileState, shown: { c: V3; baked: number } | null, me: V3, baked: number, range: number, radius: number, now: number): boolean {
  if (now < ts.retryAt) return false;
  const stride = tileStride(range);
  // One on its way: only a walk on from where it was asked for is worth another.
  if (ts.pending) return metres(me, ts.pending.c, radius) > stride;
  if (!shown) return true;
  if (metres(me, shown.c, radius) > stride) return true;
  if (shown.baked < Math.min(6, baked)) return true; // drawn before every face was baked
  return ts.tileFog < ts.fogRev && now - ts.askedAt >= FOG_TILE_MS;
}
