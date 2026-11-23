// Ring judging, shared by the race missions (quests/trials.ts) and the open races (races.ts): did the
// feet move through a ring between two samples? Feet run about `lift` metres under a ring's centre,
// so the path is lifted to chest height and its closest approach to the centre compared with the
// ring's radius. Rings fall in order along a sampled path, each on the same segment as the one
// before or a later one (D-hunt-5: a Skipstep blink counts only if its own straight line crosses).

import type { V3 } from "./geometry.ts";

function lifted(v: V3, lift: number): V3 {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  const k = (l + lift) / l;
  return [v[0] * k, v[1] * k, v[2] * k];
}

/** Did the feet move through (or stand in) the ring centred at `c` between `a` and `b`? */
export function ringPassed(c: V3, a: V3, b: V3, radius: number, lift: number): boolean {
  const A = lifted(a, lift);
  const B = lifted(b, lift);
  const d: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  let t = dd > 1e-9 ? ((c[0] - A[0]) * d[0] + (c[1] - A[1]) * d[1] + (c[2] - A[2]) * d[2]) / dd : 0;
  t = Math.max(0, Math.min(1, t));
  const x = A[0] + d[0] * t - c[0];
  const y = A[1] + d[1] * t - c[1];
  const z = A[2] + d[2] * t - c[2];
  return Math.hypot(x, y, z) <= radius;
}

/** Index of the first segment of `pts` (from `from`, at least 1) that passes the ring at `c`, or -1. */
export function ringPassedAt(c: V3, pts: readonly V3[], from: number, radius: number, lift: number): number {
  for (let i = Math.max(1, from); i < pts.length; i++) if (ringPassed(c, pts[i - 1]!, pts[i]!, radius, lift)) return i;
  return -1;
}

/** A ring centre `lift` metres over a ground point. */
export function ringCentre(ground: V3, lift: number): V3 {
  return lifted(ground, lift);
}
