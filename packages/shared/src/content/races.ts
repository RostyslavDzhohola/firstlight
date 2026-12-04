// Open races (lane worlds, 2026-11-23): one standing ring course per body that anyone can run at any
// time, alone or against whoever else is on it. Passing the first ring starts your clock; the rings
// fall in order (judged like the race missions' rings: apps/server/src/world/ringJudge.ts); the last
// one stops it. Each body's best times are saved (game.db `race_time`) and shown on the post at the
// start line and in the board panel. Agents and test accounts run but never rank.
//
// Courses start beside a pad, outside its safe ring, and loop out and back. Which bodies have one
// is the one table RACE_COURSES; a body without a row has none. Course ids are persistence keys:
// never rename or reuse one.

import { BODIES, type BodyId } from "../planet/bodies.ts";
import { offsetDir } from "./places.ts";
import { padDirs, type Dir } from "../planet/pads.ts";

export interface RaceCourse {
  id: string;
  body: BodyId;
  name: string;
  /** The pad the start line stands beside. */
  pad: number;
  /** Ring centres as east/north metres from the pad's centre, in order: the start first, the finish last. */
  rings: readonly { east: number; north: number }[];
  /** A ring counts within this many metres of its centre. */
  radius: number;
  /** A run longer than this is called off (s). */
  limitS: number;
}

/**
 * A loop: the start `start` metres out from the pad along `bearing` (degrees, 0 = north, 90 = east),
 * then `count` rings round a circle of `loop` metres whose near edge is the start, and the finish a
 * few metres beside the start.
 */
function loopRings(bearing: number, start: number, loop: number, count: number): { east: number; north: number }[] {
  const b = (bearing * Math.PI) / 180;
  const fx = Math.sin(b), fy = Math.cos(b); // forward (east, north)
  const rx = Math.cos(b), ry = -Math.sin(b); // right
  const cx = fx * (start + loop), cy = fy * (start + loop);
  const out: { east: number; north: number }[] = [];
  const r1 = (v: number) => Math.round(v * 10) / 10;
  for (let i = 0; i < count; i++) {
    // From the near edge (angle π, towards the pad), round clockwise and back.
    const a = Math.PI + (i / count) * Math.PI * 2;
    const f = Math.cos(a) * loop, r = Math.sin(a) * loop;
    out.push({ east: r1(cx + fx * f + rx * r), north: r1(cy + fy * f + ry * r) });
  }
  // The finish: beside the start, 9 m to its left, so crossing the start again doesn't finish a run.
  out.push({ east: r1(fx * (start + 2) - rx * 9), north: r1(fy * (start + 2) - ry * 9) });
  return out;
}

export const RACE_COURSES: readonly RaceCourse[] = [
  // Pads and bearings picked for dry, gentle ground clear of walls, sites, other pads and the arena
  // (races.test.ts holds them to it).
  { id: "arcadia_loop", body: "arcadia", name: "Brightfield Loop", pad: 3, rings: loopRings(270, 26, 55, 9), radius: 4.5, limitS: 150 },
  { id: "hollowmere_loop", body: "hollowmere", name: "Fenrunner's Round", pad: 2, rings: loopRings(0, 26, 55, 9), radius: 4.5, limitS: 150 },
  { id: "meridian_loop", body: "meridian", name: "Salt Mile", pad: 6, rings: loopRings(180, 26, 65, 9), radius: 4.5, limitS: 160 },
  { id: "lumen_loop", body: "lumen", name: "Low-G Lap", pad: 1, rings: loopRings(135, 26, 55, 9), radius: 5, limitS: 150 },
  // Scoria (D-planet-1): a tighter loop on a basalt shelf north-north-west of pad 2, at least 3.8 m above
  // the lava and dry for 6 m either side of the line, so nobody runs into a burn.
  { id: "scoria_loop", body: "scoria", name: "Cinder Lap", pad: 2, rings: loopRings(340, 26, 45, 9), radius: 4.5, limitS: 140 },
];

export const RACE_BY_ID: ReadonlyMap<string, RaceCourse> = new Map(RACE_COURSES.map((c) => [c.id, c]));

export function raceCourseOn(body: BodyId): RaceCourse | null {
  return RACE_COURSES.find((c) => c.body === body) ?? null;
}

/** Unit directions of a course's ring centres. */
export function raceRingDirs(c: RaceCourse): Dir[] {
  const pad = padDirs(BODIES[c.body])[c.pad]!;
  return c.rings.map((r) => offsetDir(pad, r.east, r.north, BODIES[c.body].radius));
}

/** Ring centres stand this far above the ground (the race missions' RING_LIFT). */
export const RACE_RING_LIFT = 1.6;

/** Ring centres on the ground of `groundHeight` (shared terrain on both sides), lifted RACE_RING_LIFT. */
export function raceRingPositions(c: RaceCourse, groundHeight: (x: number, y: number, z: number) => number): [number, number, number][] {
  const def = BODIES[c.body];
  return raceRingDirs(c).map((d) => {
    const g = Math.max(groundHeight(d[0], d[1], d[2]), def.waterLevel);
    const r = def.radius + g + RACE_RING_LIFT;
    return [d[0] * r, d[1] * r, d[2] * r];
  });
}

/** "1:02.35" */
export function raceClock(ms: number): string {
  const s = Math.max(0, ms) / 1000;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, "0")}`;
}
