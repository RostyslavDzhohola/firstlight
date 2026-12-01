// Scoria, the forge-world (D-planet-1): the portal there from Portus and back, the terrain's promises
// (dry pads, a volcano with a crater, cooled glass you can stand on), and a room filled with the
// Kilnborn, two players in it together.

import { afterEach, describe, expect, it } from "vitest";
import type { Room } from "@colyseus/sdk";
import { matchMaker } from "@colyseus/core";
import { anchorDir, BODIES, BODY_IDS, createTerrain, DRY_PAD_INNER, padDirs, portalSpots } from "@firstlight/shared";
import { NPC_AREAS, NPC_DEFS } from "@firstlight/shared/content/npcs";
import { MISSION_BY_ID } from "@firstlight/shared/content/missions";
import { objectPos, WORLD_OBJECT_BY_ID } from "@firstlight/shared/content/world";
import { placeDir } from "@firstlight/shared/content/places";
import { bossArena } from "@firstlight/shared/content/arenas";
import { isSafe, lavaAt } from "@firstlight/shared";
import type { Game } from "../src/app.ts";
import type { BodyRoom } from "../src/world/BodyRoom.ts";
import { NPC_TUNING } from "../src/world/npc/tuning.ts";
import { joinAs, safeLeave, startServer, waitFor } from "./helpers.ts";
import { ask } from "./npc-bots.ts";

const scoria = BODIES.scoria;
const terrain = createTerrain("scoria");

describe("Scoria's ground (D-planet-1)", () => {
  it("is a body of its own: 850 m, twelve pads, levels 8–16, lava for water", () => {
    expect(BODY_IDS).toContain("scoria");
    expect(scoria.radius).toBe(850);
    expect(padDirs(scoria)).toHaveLength(12);
    expect(scoria.levels).toEqual([8, 16]);
    expect(scoria.lava).toBe(true);
  });

  it("keeps every pad and the ground round it out of the lava", () => {
    for (const [i, p] of padDirs(scoria).entries()) {
      expect(terrain.padHeights[i]!, `pad ${i}`).toBeGreaterThan(scoria.waterLevel + 1);
      // A ring of points DRY_PAD_INNER − 5 m out from each pad: all dry.
      const { fwd, right } = tangent(p);
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2, m = (DRY_PAD_INNER - 5) / scoria.radius;
        const d = norm([p[0] + (fwd[0] * Math.cos(a) + right[0] * Math.sin(a)) * m, p[1] + (fwd[1] * Math.cos(a) + right[1] * Math.sin(a)) * m, p[2] + (fwd[2] * Math.cos(a) + right[2] * Math.sin(a)) * m]);
        expect(terrain.groundHeight(d[0], d[1], d[2]), `pad ${i} bearing ${k * 15}`).toBeGreaterThan(scoria.waterLevel);
      }
    }
  });

  it("raises Mount Bellows with a sunken crater floor, fills Crucible Lake with lava and Slagmere with solid glass", () => {
    const bellows = anchorDir(scoria, scoria.peaks[0]!.at);
    const floor = terrain.rawHeight(...bellows);
    const rimDir = towards(bellows, padDirs(scoria)[0]!, scoria.peaks[0]!.crater!.radius);
    expect(floor).toBeGreaterThan(90);
    expect(terrain.rawHeight(...rimDir) - floor).toBeGreaterThan(30);
    expect(terrain.rawHeight(...anchorDir(scoria, scoria.lakes[0]!.at))).toBeLessThan(scoria.waterLevel - 5);
    const glass = terrain.rawHeight(...anchorDir(scoria, scoria.lakes[1]!.at));
    expect(glass).toBeGreaterThan(scoria.waterLevel);
    expect(glass).toBeLessThan(scoria.waterLevel + 1);
  });

  it("has a portal from Portus and its own portal home", () => {
    expect(portalSpots(BODIES.portus, createTerrain("portus")).map((p) => p.to)).toEqual(["arcadia", "hollowmere", "meridian", "scoria"]);
    expect(portalSpots(scoria, terrain).map((p) => p.to)).toEqual(["portus"]);
  });
});

describe("Orla Clinker's three missions (docs/story BIBLE §5.1)", () => {
  it("S1 hunts Slaglings in Sootbough, where they spawn", () => {
    const m = MISSION_BY_ID.get("S1")!;
    expect(m).toMatchObject({ body: "scoria", type: "hunt", hunt: { place: "sootbough", targets: [{ npcKind: "slagling", count: 8 }] } });
    const area = NPC_AREAS.find((a) => a.id === "sootbough")!;
    expect(area.groups.some((g) => g.members.some((x) => x.kind === "slagling"))).toBe(true);
  });

  it("S2's hammer lies on the dry Slag Causeway, and S3's Vent Terrace is on the crater rim, out of the lava", () => {
    const g = (x: number, y: number, z: number) => terrain.groundHeight(x, y, z);
    const hammer = objectPos(WORLD_OBJECT_BY_ID.get(MISSION_BY_ID.get("S2")!.find!.object)!, g);
    expect(lavaAt(scoria, ...hammer, terrain.groundHeightAt(...hammer))).toBe(false);
    expect(Math.hypot(...hammer) - scoria.radius).toBeGreaterThan(scoria.waterLevel + 0.5);
    const vt = placeDir("vent_terrace");
    expect(terrain.groundHeight(...vt)).toBeGreaterThan(150);
    expect(lavaAt(scoria, vt[0] * 900, vt[1] * 900, vt[2] * 900, terrain.groundHeight(...vt))).toBe(false);
  });

  it("Anvil Rest's shop and guide stand inside its walls, in the safe zone", () => {
    for (const id of ["guide_scoria", "shop_scoria"]) {
      const p = objectPos(WORLD_OBJECT_BY_ID.get(id)!, (x, y, z) => terrain.groundHeight(x, y, z));
      expect(isSafe(scoria, ...p), id).toBe(true);
    }
  });
});

describe("a Scoria room", () => {
  let game: Game | null = null;
  const rooms: Room[] = [];
  afterEach(async () => {
    for (const r of rooms.splice(0)) await safeLeave(r);
    await game?.close();
    NPC_TUNING.ambient = false;
  });

  it("takes travel from Portus's ember portal and holds two players among the Kilnborn", async () => {
    game = await startServer();
    const r = await joinAs(game, "forgeward", "portus", { starter: 0 });
    rooms.push(r);
    const room = matchMaker.getLocalRoomById(r.roomId) as unknown as BodyRoom;
    await waitFor(() => room.actors.has(r.sessionId));
    const a = room.actors.get(r.sessionId)!;
    const spot = room.portals.find((p) => p.to === "scoria")!;
    a.state.x = a.lastX = spot.center[0];
    a.state.y = a.lastY = spot.center[1];
    a.state.z = a.lastZ = spot.center[2];
    r.send("travel", { to: "scoria" });
    await waitFor(() => a.char.travelTo === "scoria");

    NPC_TUNING.ambient = true;
    const one = await joinAs(game, "smith-one", "scoria", { starter: 0 }, "admin");
    const two = await joinAs(game, "smith-two", "scoria", { starter: 1 });
    rooms.push(one, two);
    expect(two.roomId).toBe(one.roomId);
    const sroom = matchMaker.getLocalRoomById(one.roomId) as unknown as BodyRoom;
    await waitFor(() => sroom.actors.size === 2);
    const kilnborn = new Set(NPC_DEFS.flatMap((d, i) => (d.family === "kilnborn" ? [i] : [])));
    expect([...kilnborn].map((i) => NPC_DEFS[i]!.id)).toEqual(["slagling", "kiln_hound", "glassback", "bellows_priest"]);
    let kinds: number[] = [];
    await waitFor(() => {
      void ask<{ npcs: { kind: number }[] }>(one, "npcList", { cmd: "list" }).then((l) => (kinds = l.npcs.map((n) => n.kind)), () => {});
      return kinds.some((k) => kilnborn.has(k));
    }, 20_000);
    expect(kinds.filter((k) => !kilnborn.has(k) && NPC_DEFS[k]!.id !== "kilnwright").map((k) => NPC_DEFS[k]!.id)).toEqual([]);
  }, 60_000);

  it("keeps the Kilnwright in the Crucible Hearth, with its two Sluice Valves 30 m apart on the crater floor", async () => {
    game = await startServer();
    NPC_TUNING.ambient = true;
    const r = await joinAs(game, "hearth-watcher", "scoria", { starter: 0 }, "admin");
    rooms.push(r);
    const room = matchMaker.getLocalRoomById(r.roomId) as unknown as BodyRoom;
    const info = await ask<{ boss: string; status: string; hp: number; maxHp: number; id: string }>(r, "bossInfo", { cmd: "boss", action: "spawn" });
    expect(info.boss).toBe("kilnwright");
    // 24,000 for two (one player here counts as two, content.md §4.1).
    await waitFor(() => !!room.npcActors.get(info.id) || [...room.npcActors.values()].some((n) => NPC_DEFS[n.state.kind]!.id === "kilnwright"), 10_000);
    const npc = [...room.npcActors.values()].find((n) => NPC_DEFS[n.state.kind]!.id === "kilnwright")!;
    expect(npc.state.maxHp).toBe(24_000);
    const at = [npc.state.x, npc.state.y, npc.state.z];
    const centre = anchorDir(scoria, scoria.peaks[0]!.at);
    const l = Math.hypot(...at);
    expect(Math.hypot(at[0]! / l - centre[0], at[1]! / l - centre[1], at[2]! / l - centre[2]) * scoria.radius).toBeLessThan(26);
    expect(room.bodyDef.id).toBe("scoria");
    const arena = bossArena(terrain)!;
    expect(arena.boss).toBe("kilnwright");
    // 30 m apart along the ground (the angle between them on the 850 m sphere).
    const [p0, p1] = arena.plates.map((p) => { const k = Math.hypot(...p); return p.map((v) => v / k); });
    expect(Math.acos(p0![0]! * p1![0]! + p0![1]! * p1![1]! + p0![2]! * p1![2]!) * scoria.radius).toBeCloseTo(30, 0);
    for (const p of arena.plates) expect(lavaAt(scoria, ...p, terrain.groundHeightAt(...p))).toBe(false);
  }, 60_000);
});

type V = [number, number, number];
function norm(v: V): V {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
}
function tangent(up: readonly number[]): { fwd: V; right: V } {
  const ref: V = Math.abs(up[2]!) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const k = ref[0] * up[0]! + ref[1] * up[1]! + ref[2] * up[2]!;
  const fwd = norm([ref[0] - k * up[0]!, ref[1] - k * up[1]!, ref[2] - k * up[2]!]);
  return { fwd, right: norm([fwd[1] * up[2]! - fwd[2] * up[1]!, fwd[2] * up[0]! - fwd[0] * up[2]!, fwd[0] * up[1]! - fwd[1] * up[0]!]) };
}
/** `m` metres from `a` along the surface toward `b`. */
function towards(a: readonly number[], b: readonly number[], m: number): V {
  const k = a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const t = norm([b[0]! - k * a[0]!, b[1]! - k * a[1]!, b[2]! - k * a[2]!]);
  const ang = m / scoria.radius;
  return [a[0]! * Math.cos(ang) + t[0] * Math.sin(ang), a[1]! * Math.cos(ang) + t[1] * Math.sin(ang), a[2]! * Math.cos(ang) + t[2] * Math.sin(ang)];
}
