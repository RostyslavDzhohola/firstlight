import { describe, expect, it } from "vitest";
import { BODIES, createTerrain, padDirs } from "@firstlight/shared";
import { OUTPOSTS } from "@firstlight/shared/content/padOutposts";
import { PAD_APRON_RADIUS } from "@firstlight/shared/planet/outpostGround";
import { outpostAnchor, siteDir } from "@firstlight/shared/planet/sites";
import { padGrassMask, PALETTES, terrainColor } from "./palette.ts";
import type { Region } from "@firstlight/shared/planet/regionNoise";
import { siteGrassMask } from "./siteGrass.ts";
import { prefabPoint, wildSitePlacements } from "@firstlight/shared/planet/wildSites";

describe("grass around landing pads (live smoke test: blades grew through Dawnpad)", () => {
  const arcadia = BODIES.arcadia;
  const pads = padDirs(arcadia);
  const R = arcadia.radius;
  /** A direction `m` metres (arc) from pad 0 along a tangent. */
  const near = (m: number): [number, number, number] => {
    const [x, y, z] = pads[0]!;
    const t = Math.abs(y) < 0.9 ? [z, 0, -x] : [0, -z, y];
    const tl = Math.hypot(t[0]!, t[1]!, t[2]!);
    const a = m / R;
    const d = [x * Math.cos(a) + (t[0]! / tl) * Math.sin(a), y * Math.cos(a) + (t[1]! / tl) * Math.sin(a), z * Math.cos(a) + (t[2]! / tl) * Math.sin(a)];
    return [d[0]!, d[1]!, d[2]!];
  };

  it("is bare on the stone disc and the paved apron round it (D42), fades in past the apron and is full a few metres out", () => {
    expect(padGrassMask(pads, ...near(0), R)).toBe(0);
    expect(padGrassMask(pads, ...near(8.6), R)).toBe(0);
    expect(padGrassMask(pads, ...near(PAD_APRON_RADIUS), R)).toBe(0);
    const rim = padGrassMask(pads, ...near(11.6), R);
    expect(rim).toBeGreaterThan(0);
    expect(rim).toBeLessThan(1);
    expect(padGrassMask(pads, ...near(14), R)).toBe(1);
  });
});

describe("grass round a pad outpost (D42)", () => {
  it("doesn't grow on the outpost's paths or under its buildings, and grows away from them", () => {
    for (const body of ["arcadia", "hollowmere", "meridian"] as const) {
      const def = BODIES[body];
      const mask = siteGrassMask(createTerrain(body))!;
      const a = outpostAnchor(createTerrain(body));
      const at = (e: number, n: number) => mask(...siteDir(a, e, n, def.radius));
      for (const pa of OUTPOSTS[body].paths) for (const [e, n] of pa.pts) expect(at(e, n), `${body} path`).toBe(0);
      const big = OUTPOSTS[body].layout.find((it) => OUTPOSTS[body].prefabs[it[0]]!.cls === "building")!;
      expect(at(big[1], big[2]), `${body} building`).toBe(0);
      // Far from the outpost (and on the far side of the planet) the mask stays out of the way.
      expect(at(0, 90)).toBe(1);
      const p0 = padDirs(def)[0]!;
      expect(mask(-p0[0], -p0[1], -p0[2])).toBe(1);
    }
    expect(siteGrassMask(createTerrain("portus"))).not.toBeNull();
  });
});

describe("grass round the wild sites (lane sitefix: it grew through every hall's floor)", () => {
  it("doesn't grow on any site's floors or under its walls, on every body, and grows a little way off", () => {
    let floors = 0;
    for (const body of ["arcadia", "hollowmere", "meridian", "lumen"] as const) {
      const t = createTerrain(body);
      const mask = siteGrassMask(t)!;
      for (const p of wildSitePlacements(t)) {
        const at = (x: number, z: number) => mask(...prefabPoint(p.frame, x, z, 0));
        for (const [, cx, cz, hx, hz] of p.prefab.floors ?? []) {
          floors++;
          expect(at(cx, cz), `${p.site.id} floor centre`).toBe(0);
          // Near the floor's corners too (shrunk a little: a disc's corner is outside it).
          expect(at(cx + hx * 0.6, cz + hz * 0.6), `${p.site.id} floor edge`).toBe(0);
        }
        for (const [, cx, cz, , , y0] of p.prefab.solids) if (y0 <= 0.3) expect(at(cx, cz), `${p.site.id} solid`).toBe(0);
        expect(at(p.prefab.foot + 8, 0), `${p.site.id} outside`).toBe(1);
      }
    }
    // Every walk-in site has a floor: the three halls, the barrow, the observatory, the pump station's pad.
    expect(floors).toBeGreaterThanOrEqual(6);
  });
});

describe("ground regions and worn earth (D-gfx-worlds-1, #7)", () => {
  const colour = (body: "arcadia" | "hollowmere" | "meridian", region: Region | null, wear = 0) => {
    const out = new Float32Array(3);
    terrainColor(PALETTES[body], 12, 0, 1, 0, out, 0, region, wear);
    return Array.from(out);
  };
  const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

  it("a dry region, a deep one and a lush one are three different grounds on every planet", () => {
    for (const body of ["arcadia", "hollowmere", "meridian"] as const) {
      const lush = colour(body, { dry: 0, deep: 0, patch: 0 });
      const dry = colour(body, { dry: 1, deep: 0, patch: 0 });
      const deep = colour(body, { dry: 0, deep: 1, patch: 0 });
      expect(dist(lush, dry), body).toBeGreaterThan(0.03);
      expect(dist(lush, deep), body).toBeGreaterThan(0.01);
      expect(dist(dry, deep), body).toBeGreaterThan(0.03);
    }
  });

  it("without a region (the map) the ground is the plain two-tone mix, and wear turns it to earth", () => {
    const plain = colour("arcadia", null);
    const worn = colour("arcadia", null, 1);
    const dirt = PALETTES.arcadia.dirt;
    expect(dist(worn, [...dirt])).toBeLessThan(dist(plain, [...dirt]));
    expect(dist(worn, [...dirt])).toBeLessThan(0.02);
  });
});
