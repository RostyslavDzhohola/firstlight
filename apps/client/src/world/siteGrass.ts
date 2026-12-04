// Where the built places keep grass off the ground (D38, D42, D-sitefix-1): Portus' paving, streets and
// footprints (planet/townGround.ts), a planet outpost's apron, paths and footprints round pad 0
// (planet/outpostGround.ts), and every wild site's floors and the ground under its walls
// (planet/wildSites.ts, the prefab's `floors` and its solids that reach the ground). Shared by the
// terrain worker (per-vertex grass weights and worn earth) and the grass system (per blade), so both agree.

import { padDirs, type Terrain } from "@firstlight/shared";
import { OUTPOST_GROUND_HALF, outpostGrass } from "@firstlight/shared/planet/outpostGround";
import { siteAnchor, siteCoords, townCoords } from "@firstlight/shared/planet/townFrame";
import { townGrass } from "@firstlight/shared/planet/townGround";
import { wildSitePlacements, type WildSitePlacement } from "@firstlight/shared/planet/wildSites";

type Mask = (x: number, y: number, z: number) => number;

/** Bare ground round a site's footprints: fully bare this far out (m), grass back over the next `FADE`. */
export const SITE_BARE = { floor: 0.35, solid: 0.2 } as const;
const FADE = { floor: 0.8, solid: 0.5 } as const;

/** A footprint in a site's prefab frame: box or disc, its centre, half sizes, yaw (cos, sin), bare margin, fade. */
interface Foot {
  disc: boolean;
  cx: number; cz: number; hx: number; hz: number;
  c: number; s: number;
  bare: number; fade: number;
}

/** Signed distance (m) from prefab point (x, z) to a footprint's edge (negative inside). */
function footDist(f: Foot, x: number, z: number): number {
  const dx = x - f.cx, dz = z - f.cz;
  if (f.disc) return Math.sqrt(dx * dx + dz * dz) - f.hx;
  // The solid's axes in the prefab frame (sites.ts placeSolids): x' = (c, -s), z' = (s, c).
  const lx = Math.abs(f.c * dx - f.s * dz) - f.hx;
  const lz = Math.abs(f.s * dx + f.c * dz) - f.hz;
  const ox = lx > 0 ? lx : 0, oz = lz > 0 ? lz : 0;
  return Math.sqrt(ox * ox + oz * oz) + Math.min(Math.max(lx, lz), 0);
}

/** The footprints that keep grass off a site: its floors, and its solids that stand on the ground. */
export function siteFootprints(p: WildSitePlacement): Foot[] {
  const out: Foot[] = [];
  const add = (disc: boolean, cx: number, cz: number, hx: number, hz: number, yaw: number, kind: "floor" | "solid") => {
    const a = (yaw * Math.PI) / 180;
    out.push({ disc, cx, cz, hx, hz, c: Math.cos(a), s: Math.sin(a), bare: SITE_BARE[kind], fade: FADE[kind] });
  };
  for (const [shape, cx, cz, hx, hz, yaw] of p.prefab.floors ?? []) add(shape === 1, cx, cz, hx, hz, yaw, "floor");
  for (const [shape, cx, cz, hx, hz, y0, , yaw] of p.prefab.solids) if (y0 <= 0.3) add(shape === 1, cx, cz, hx, hz, yaw, "solid");
  return out;
}

/** Grass factor 0..1 at prefab point (x, z) of a site (0 on its floors and under its walls). */
export function footGrass(feet: readonly Foot[], x: number, z: number): number {
  let g = 1;
  for (const f of feet) {
    const d = footDist(f, x, z) - f.bare;
    if (d <= 0) return 0;
    if (d < f.fade) g = Math.min(g, d / f.fade);
  }
  return g;
}

/** Grass factor of every wild site on `terrain`'s body, or null if it has none. */
function wildSiteGrass(terrain: Terrain): Mask | null {
  const R = terrain.body.radius;
  const sites = wildSitePlacements(terrain).map((p) => {
    const feet = siteFootprints(p);
    let reach = 0;
    for (const f of feet) reach = Math.max(reach, Math.hypot(f.cx, f.cz) + Math.hypot(f.hx, f.hz) + f.bare + f.fade);
    const chord = 2 * Math.sin(Math.min(Math.PI / 2, (reach + 1) / (2 * R)));
    return { p, feet, d: p.dir, cos: 1 - (chord * chord) / 2, rb: R + p.base };
  }).filter((s) => s.feet.length > 0);
  if (sites.length === 0) return null;
  return (x, y, z) => {
    const l = Math.sqrt(x * x + y * y + z * z);
    const ux = x / l, uy = y / l, uz = z / l;
    for (const s of sites) {
      if (ux * s.d[0] + uy * s.d[1] + uz * s.d[2] < s.cos) continue;
      // The point on the site's base plane: its prefab x (right) and z (front).
      const f = s.p.frame;
      const qx = ux * s.rb - f.px, qy = uy * s.rb - f.py, qz = uz * s.rb - f.pz;
      return footGrass(s.feet, qx * f.rx + qy * f.ry + qz * f.rz, qx * f.fx + qy * f.fy + qz * f.fz);
    }
    return 1;
  };
}

/** Grass factor 0..1 at a planet point (any length) for `terrain`'s built places, or null if it has none. */
export function siteGrassMask(terrain: Terrain): Mask | null {
  const body = terrain.body;
  const R = body.radius;
  const at: [number, number] = [0, 0];
  if (body.terrain.kind === "hub") {
    return (x, y, z) => {
      townCoords(x, y, z, R, at);
      return townGrass(at[0], at[1]);
    };
  }
  const wild = wildSiteGrass(terrain);
  if (body.id !== "arcadia" && body.id !== "hollowmere" && body.id !== "meridian") return wild;
  const pad = padDirs(body)[0]!;
  const anchor = siteAnchor(pad);
  // Outside the outpost's raster (a cheap chord test against pad 0) grass grows as before.
  const reach = Math.sin(Math.min(Math.PI / 2, (OUTPOST_GROUND_HALF * 1.45) / R));
  const reach2 = reach * reach;
  const outpost: Mask = (x, y, z) => {
    const l = Math.sqrt(x * x + y * y + z * z);
    const dx = x / l - pad[0], dy = y / l - pad[1], dz = z / l - pad[2];
    if (dx * dx + dy * dy + dz * dz > reach2) return 1;
    siteCoords(anchor, x, y, z, R, at);
    return outpostGrass(body.id, at[0], at[1]);
  };
  return wild ? (x, y, z) => Math.min(outpost(x, y, z), wild(x, y, z)) : outpost;
}
