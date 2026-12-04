// The writer's story (2026-11-23, lane story-build): chains hang together, every step's objective sits
// where gleams.test.ts puts the trials' (dry, out of safe ground, clear of structures, boss arenas and
// Easter-egg parts), and the new characters stand on clear floor inside their safe rings without
// blocking pads, paths, stalls, portals or each other (world geometry is frozen: placement only).

import { describe, expect, it } from "vitest";
import { BODIES, type BodyId } from "../planet/bodies.ts";
import { createTerrain } from "../planet/terrain.ts";
import { isSafe, nearSafeZone } from "../planet/zones.ts";
import { structureCollider } from "../planet/sites.ts";
import { natureSolids } from "../planet/natureSolids.ts";
import { portalSpots } from "../planet/portals.ts";
import { wildSitePlacements } from "../planet/wildSites.ts";
import { OUTPOSTS, type OutpostBody } from "./padOutposts.ts";
import { TOWN_STREETS } from "./portusTown.ts";
import { SHOP_SPOTS } from "./shops.ts";
import { offsetDir, placeDir } from "./places.ts";
import { bossArena } from "./arenas.ts";
import { CHAINS, chainMissions, chainView, canTake, openStepsFrom, stepLabel, nextStep } from "./chains.ts";
import { MISSIONS, MISSION_BY_ID, missionGiver } from "./missions.ts";
import { CHARACTER_BY_OBJECT, STORY_CAST } from "./dialogue.ts";
import { objectPos, surfaceDistance, WORLD_OBJECT_BY_ID, WORLD_OBJECTS, type WorldObjectDef } from "./world.ts";
import { STORY_OBJECTS } from "./storyWorld.ts";

const STORY = MISSIONS.filter((m) => m.chain);

describe("chains", () => {
  it("number their steps 1…n, each requiring an earlier step of its chain", () => {
    expect(STORY.map((m) => m.id)).toEqual(["P1", "P2", "P4", "AC1", "AC2", "AC3", "HM1", "HM2", "HM3", "LM1", "LM2", "LM3", "MR1", "MR2", "MR3", "MR4", "XW1", "XW2", "XW3", "XW5", "XW6", "P3", "XW4", "XW7", "SC1", "SC2", "SC3", "SC4"]);
    for (const c of CHAINS) {
      const built = chainMissions(c.id);
      const steps = [...built.map((m) => m.step!), ...c.later.map((l) => l.step)].sort((a, b) => a - b);
      expect(steps, c.id).toEqual(Array.from({ length: c.steps }, (_, i) => i + 1));
      expect(built[0]!.requires, c.id).toBeUndefined();
      for (const m of built.slice(1)) {
        const req = MISSION_BY_ID.get(m.requires!);
        expect(req?.chain, m.id).toBe(c.id);
        // The nearest built step before it (a Scoria step in between waits for the planet lane).
        expect(req?.step, m.id).toBe(Math.max(...built.filter((x) => x.step! < m.step!).map((x) => x.step!)));
      }
    }
    expect(CHAINS.filter((c) => c.main).map((c) => c.name)).toEqual(["The Draft of First Light"]);
  });

  it("are handed out by story characters, the main quest by three of them across the worlds", () => {
    for (const m of STORY) {
      const g = WORLD_OBJECT_BY_ID.get(missionGiver(m))!;
      expect(g.look, m.id).toBe("character");
      expect(g.name, m.id).toBe(m.guide);
      expect(STORY_CAST).toContain(CHARACTER_BY_OBJECT.get(g.id));
    }
    expect([...new Set(chainMissions("first_draft").map((m) => m.giver))]).toEqual(["bramwell_holt", "tomas_kerr", "nadia_pelham"]);
  });

  it("open a step once the one before it is done, and show the whole chain", () => {
    const held = [{ id: "XW1", done: true }, { id: "XW2", done: false }];
    expect(canTake(MISSION_BY_ID.get("XW1")!, [])).toBe(true);
    expect(canTake(MISSION_BY_ID.get("XW2")!, [])).toBe(false);
    expect(canTake(MISSION_BY_ID.get("XW2")!, [{ id: "XW1", done: true }])).toBe(true);
    expect(canTake(MISSION_BY_ID.get("XW2")!, [{ id: "XW1", done: false }])).toBe(false);
    expect(chainView(CHAINS[0]!, held).map((s) => `${s.step}:${s.state}`)).toEqual(["1:done", "2:active", "3:locked", "4:locked", "5:locked", "6:locked", "7:locked"]);
    expect(openStepsFrom("tomas_kerr", [{ id: "XW1", done: true }]).map((m) => m.id)).toEqual(["LM1", "XW2"]);
    expect(openStepsFrom("tomas_kerr", []).map((m) => m.id)).toEqual(["LM1"]);
    expect(stepLabel(MISSION_BY_ID.get("XW2")!)).toBe("The Draft of First Light · 2 of 7");
    expect(nextStep("XW1")?.id).toBe("XW2");
    expect(nextStep("XW6")?.id).toBe("XW7");
    expect(nextStep("XW7")).toBeNull();
    // Every step of the script is built: nothing waits for a world any more.
    expect(CHAINS.every((c) => c.later.length === 0 && chainMissions(c.id).length === c.steps)).toBe(true);
  });
});

const terrains = new Map<BodyId, ReturnType<typeof createTerrain>>();
const terrain = (b: BodyId) => terrains.get(b) ?? (terrains.set(b, createTerrain(b)), terrains.get(b)!);
const at = (o: WorldObjectDef) => objectPos(o, (x, y, z) => terrain(o.body).groundHeight(x, y, z));
const eggParts = (b: BodyId) => WORLD_OBJECTS.filter((o) => o.body === b && o.egg).map(at);

function natureClear(body: BodyId, p: readonly number[], offsets: readonly (readonly [number, number])[]): boolean {
  const ns = natureSolids(terrain(body));
  ns.warm(p[0]!, p[1]!, p[2]!, 12, Infinity);
  const l = Math.hypot(p[0]!, p[1]!, p[2]!);
  return offsets.every(([e, n]) => {
    const d = offsetDir([p[0]! / l, p[1]! / l, p[2]! / l], e, n, BODIES[body].radius);
    const r = BODIES[body].radius + terrain(body).groundHeight(d[0], d[1], d[2]) + 0.3;
    return ns.isClear({ x: d[0] * r, y: d[1] * r, z: d[2] * r });
  });
}
const AROUND_3 = [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [3, 0], [-3, 0], [0, 3], [0, -3]] as const;

function dry(body: BodyId, p: readonly number[]) {
  const d = Math.hypot(p[0]!, p[1]!, p[2]!);
  return terrain(body).groundHeight(p[0]! / d, p[1]! / d, p[2]! / d) > BODIES[body].waterLevel;
}

describe("story objective sites", () => {
  it("rings, pieces and beacons: dry, out of safe zones, clear of structures, boss arenas and egg parts", () => {
    const sites = STORY.flatMap((m) => [...(m.race?.rings ?? []), ...(m.collect?.pieces ?? []), ...(m.defend ? [m.defend.beacon] : [])].map((id) => ({ m, o: WORLD_OBJECT_BY_ID.get(id)! })));
    expect(sites.length).toBe(5 + 6 + 1 + 1 + 5 + 6 + 7 + 6 + 1 + 5 + 8 + 1 + 8 + 1); // P1 P3 P4 AC3 HM1 LM1 LM2 MR2 MR4 XW4 XW6 XW7 SC3 SC4
    for (const { m, o } of sites) {
      const t = terrain(o.body);
      const p = at(o);
      expect(o.clearing, o.id).toBe(false);
      expect(natureClear(o.body, p, AROUND_3), `${o.id} nature`).toBe(true);
      expect(dry(o.body, p), `${o.id} dry`).toBe(true);
      expect(nearSafeZone(BODIES[o.body], p[0], p[1], p[2], m.defend ? m.defend.radius + 5 : 5), `${o.id} safe zone`).toBe(false);
      expect(structureCollider(t).near(p[0], p[1], p[2], 6), `${o.id} structure`).toBe(false);
      const arena = bossArena(t);
      if (arena) expect(surfaceDistance(arena.centre, p), `${o.id} arena`).toBeGreaterThan(arena.radius + 100);
      for (const e of eggParts(o.body)) expect(surfaceDistance(e, p), `${o.id} egg part`).toBeGreaterThan(30);
    }
  }, 60_000);

  it("relics and reach targets: dry, out of safe zones, on clear ground, clear of boss arenas and egg parts", () => {
    const spots = [
      ...STORY.filter((m) => m.find).map((m) => ({ id: m.find!.object, body: m.body, p: at(WORLD_OBJECT_BY_ID.get(m.find!.object)!) })),
      ...STORY.filter((m) => m.reach).map((m) => {
        const d = placeDir(m.reach!.place);
        const r = BODIES[m.body].radius + terrain(m.body).groundHeight(d[0], d[1], d[2]);
        return { id: m.reach!.place, body: m.body, p: [d[0] * r, d[1] * r, d[2] * r] as [number, number, number] };
      }),
    ];
    expect(spots.length).toBe(6 + 2); // finds: P2 AC2 MR3 XW1 XW3 SC1; reaches: HM3 XW2
    for (const { id, body, p } of spots) {
      const l = Math.hypot(...p);
      expect(dry(body, p), `${id} dry`).toBe(true);
      expect(nearSafeZone(BODIES[body], p[0], p[1], p[2], 5), `${id} safe zone`).toBe(false);
      expect(structureCollider(terrain(body)).isClear({ x: (p[0] * (l + 0.3)) / l, y: (p[1] * (l + 0.3)) / l, z: (p[2] * (l + 0.3)) / l }), `${id} structure`).toBe(true);
      expect(natureClear(body, p, [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]), `${id} nature`).toBe(true);
      const arena = bossArena(terrain(body));
      if (arena) expect(surfaceDistance(arena.centre, p), `${id} arena`).toBeGreaterThan(arena.radius + 100);
      for (const e of eggParts(body)) expect(surfaceDistance(e, p), `${id} egg part`).toBeGreaterThan(30);
    }
  }, 60_000);

  it("MR2's relay-cards lie round the Foreclosed Depot", () => {
    const t = terrain("meridian");
    const w = wildSitePlacements(t).find((x) => x.site.id === "foreclosed_depot")!;
    const r = BODIES.meridian.radius;
    const depot = [w.dir[0] * r, w.dir[1] * r, w.dir[2] * r];
    for (const id of MISSION_BY_ID.get("MR2")!.collect!.pieces) {
      const d = surfaceDistance(depot, at(WORLD_OBJECT_BY_ID.get(id)!));
      expect(d, id).toBeGreaterThan(20);
      expect(d, id).toBeLessThan(60);
    }
  });
});

describe("the story cast", () => {
  const cast = STORY_OBJECTS.filter((o) => o.look === "character");
  const segDist = (px: number, py: number, a: readonly number[], b: readonly number[]) => {
    const dx = b[0]! - a[0]!, dy = b[1]! - a[1]!;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]!) * dx + (py - a[1]!) * dy) / l2)) : 0;
    return Math.hypot(px - a[0]! - t * dx, py - a[1]! - t * dy);
  };

  it("fourteen: Portus 3, Arcadia 2, Hollowmere 2, Lumen 2, Meridian 2, Scoria 3", () => {
    const count = (b: BodyId) => cast.filter((o) => o.body === b).length;
    expect([count("portus"), count("arcadia"), count("hollowmere"), count("lumen"), count("meridian"), count("scoria")]).toEqual([3, 2, 2, 2, 2, 3]);
    expect(cast.every((o) => o.trigger === "interact" && CHARACTER_BY_OBJECT.has(o.id))).toBe(true);
  });

  it("stand on clear floor inside their safe ring, off the pad, paths, stalls, portals and each other's toes", () => {
    for (const o of cast) {
      const t = terrain(o.body);
      const p = at(o);
      const body = BODIES[o.body];
      expect(isSafe(body, p[0], p[1], p[2]), `${o.id} safe`).toBe(true);
      expect(Math.hypot(o.east ?? 0, o.north ?? 0), `${o.id} off the pad`).toBeGreaterThanOrEqual(8);
      // Nothing solid under or within 1.1 m of their feet (they don't stand in a wall or a stall).
      const sc = structureCollider(t);
      for (let k = 0; k <= 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const d = offsetDir(placeDir(o.place), (o.east ?? 0) + (k < 8 ? Math.sin(a) * 1.1 : 0), (o.north ?? 0) + (k < 8 ? Math.cos(a) * 1.1 : 0), body.radius);
        const r = body.radius + t.groundHeight(d[0], d[1], d[2]) + 0.3;
        expect(sc.isClear({ x: d[0] * r, y: d[1] * r, z: d[2] * r }), `${o.id} structure ${k}`).toBe(true);
      }
      expect(natureClear(o.body, p, [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]), `${o.id} nature`).toBe(true);
      // Off the paved paths (Portus' streets, an outpost's paths), with room to pass.
      const paths = o.body === "portus" ? TOWN_STREETS : (OUTPOSTS[o.body as OutpostBody]?.paths ?? []);
      for (const path of paths) for (let i = 0; i + 1 < path.pts.length; i++) expect(segDist(o.east ?? 0, o.north ?? 0, path.pts[i]!, path.pts[i + 1]!), `${o.id} path`).toBeGreaterThan(path.width / 2 + 0.8);
      // Clear of every other character and object you use here, of shop counters and of portals.
      for (const x of WORLD_OBJECTS.filter((x) => x.body === o.body && x.id !== o.id && !x.egg && !x.mission)) expect(surfaceDistance(at(x), p), `${o.id} near ${x.id}`).toBeGreaterThanOrEqual(4);
      for (const s of SHOP_SPOTS.filter((s) => s.body === o.body)) expect(surfaceDistance(s.pos, p), `${o.id} shop`).toBeGreaterThan(s.radius + 0.5);
      for (const s of portalSpots(body, t)) expect(surfaceDistance(s.center, p), `${o.id} portal`).toBeGreaterThanOrEqual(7);
    }
  }, 60_000);
});
