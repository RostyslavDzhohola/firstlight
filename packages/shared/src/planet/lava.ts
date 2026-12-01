// Lava (Scoria, D-planet-1): where it is and what it does, shared so the server's burn, the client's
// warning and the agents agree. A lava body's "water" is lava: ground below its water level is lava.
// The Crucible Hearth (Mount Bellows' crater floor, the boss arena) is ringed by a lava channel that
// sits above that level, so it is named here too. Numbers: docs/content.md §3.9.

import type { BodyDef } from "./bodies.ts";
import { anchorDir, type Dir } from "./pads.ts";

export const LAVA = {
  /** How often the server burns whoever stands in lava (ms). */
  tickMs: 500,
  /** Share of max HP burnt per second: wading (feet in it), swimming (deep), and creatures that aren't immune. */
  wadePerSecond: 0.12,
  deepPerSecond: 0.22,
  creaturePerSecond: 0.1,
  /** Feet this far above the ground still count as standing in it (a hop doesn't escape a tick). */
  footClearance: 0.4,
  /** The killer's name on a lava death (the death card says it). */
  killerName: "the lava",
} as const;

/** The Hearth's lava channel: a ring this far from the crater's centre, as shares of the crater's radius. */
export const CHANNEL_INNER = 0.44;
export const CHANNEL_OUTER = 0.5;

/** A volcano's crater on a lava body: its centre and radius (m), or null. */
export function lavaCrater(body: BodyDef): { dir: Dir; radius: number } | null {
  if (!body.lava) return null;
  const peak = body.peaks.find((p) => p.crater);
  return peak ? { dir: anchorDir(body, peak.at), radius: peak.crater!.radius } : null;
}

const craterCache = new Map<string, { dir: Dir; radius: number } | null>();

/**
 * Is a point with ground height `ground` (above the radius) lava? Planet-space position (any length).
 * Ground under the water level on a lava body, or the Hearth's channel ring.
 */
export function lavaAt(body: BodyDef, x: number, y: number, z: number, ground: number): boolean {
  if (!body.lava) return false;
  if (ground < body.waterLevel - 0.05) return true;
  let c = craterCache.get(body.id);
  if (c === undefined) {
    c = lavaCrater(body);
    craterCache.set(body.id, c);
  }
  if (!c) return false;
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  const dx = c.dir[0] - x / l, dy = c.dir[1] - y / l, dz = c.dir[2] - z / l;
  const d = Math.sqrt(dx * dx + dy * dy + dz * dz) * body.radius;
  return d >= c.radius * CHANNEL_INNER && d <= c.radius * CHANNEL_OUTER;
}

/** Does this creature shrug lava off? The Kilnborn are living slag, and so is the Hearth's boss. */
export function lavaImmune(def: { family: string; planet: string }): boolean {
  return def.family === "kilnborn" || (def.family === "boss" && def.planet === "scoria");
}
