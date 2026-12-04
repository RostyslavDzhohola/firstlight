// Lava on Scoria (D-planet-1): it burns a player standing in it (server-side, flagged for the HUD), a
// death in it is "the lava", the Kilnborn don't feel it while other creatures do, and Anvil Rest's
// pad is dry.

import { afterEach, describe, expect, it } from "vitest";
import type { Room } from "@colyseus/sdk";
import { matchMaker } from "@colyseus/core";
import { anchorDir, BODIES, createTerrain, lavaAt, lavaCrater, CHANNEL_INNER, CHANNEL_OUTER, LAVA, padDirs } from "@firstlight/shared";
import { NPC_DEFS } from "@firstlight/shared/content/npcs";
import { PF } from "@firstlight/shared/net/schema";
import type { Game } from "../src/app.ts";
import type { BodyRoom } from "../src/world/BodyRoom.ts";
import { joinAs, safeLeave, startServer, waitFor } from "./helpers.ts";
import { me } from "./npc-bots.ts";

const scoria = BODIES.scoria;
const terrain = createTerrain("scoria");
const R = scoria.radius;

/** A point `m` metres from the Crucible Lake's centre toward pad 0 (its middle is deep lava). */
function lakePoint(m: number): [number, number, number] {
  const c = anchorDir(scoria, scoria.lakes[0]!.at), p = padDirs(scoria)[0]!;
  const k = c[0] * p[0] + c[1] * p[1] + c[2] * p[2];
  const t = [p[0] - k * c[0], p[1] - k * c[1], p[2] - k * c[2]];
  const tl = Math.hypot(t[0]!, t[1]!, t[2]!), a = m / R;
  const d = [c[0] * Math.cos(a) + (t[0]! / tl) * Math.sin(a), c[1] * Math.cos(a) + (t[1]! / tl) * Math.sin(a), c[2] * Math.cos(a) + (t[2]! / tl) * Math.sin(a)];
  const h = R + terrain.groundHeight(d[0]!, d[1]!, d[2]!);
  return [d[0]! * h, d[1]! * h, d[2]! * h];
}

describe("where the lava is", () => {
  it("is below the water level on Scoria and in the Hearth's channel; nowhere on other bodies", () => {
    const deep = lakePoint(0);
    expect(lavaAt(scoria, ...deep, terrain.groundHeightAt(...deep))).toBe(true);
    const pad = padDirs(scoria)[0]!;
    expect(lavaAt(scoria, pad[0] * R, pad[1] * R, pad[2] * R, terrain.padHeights[0]!)).toBe(false);
    expect(lavaAt(BODIES.arcadia, 0, 500, 0, -5)).toBe(false);
    const c = lavaCrater(scoria)!;
    const p = padDirs(scoria)[0]!;
    // Half-way across the channel ring, on the side toward pad 0.
    const k = c.dir[0] * p[0] + c.dir[1] * p[1] + c.dir[2] * p[2];
    const t = [p[0] - k * c.dir[0], p[1] - k * c.dir[1], p[2] - k * c.dir[2]];
    const tl = Math.hypot(t[0]!, t[1]!, t[2]!), a = (c.radius * (CHANNEL_INNER + CHANNEL_OUTER)) / 2 / R;
    const d = [0, 1, 2].map((i) => c.dir[i]! * Math.cos(a) + (t[i]! / tl) * Math.sin(a));
    const g = terrain.groundHeight(d[0]!, d[1]!, d[2]!);
    expect(g).toBeGreaterThan(scoria.waterLevel + 50); // high on the volcano
    expect(lavaAt(scoria, d[0]! * R, d[1]! * R, d[2]! * R, g)).toBe(true);
  });
});

describe("lava in a Scoria room", () => {
  let game: Game | null = null;
  const rooms: Room[] = [];
  afterEach(async () => {
    for (const r of rooms.splice(0)) await safeLeave(r);
    await game?.close();
  });

  it("burns a player in it (flagged for the HUD) and names the lava as the killer", async () => {
    game = await startServer();
    const r = await joinAs(game, "lava-walker", "scoria", { starter: 0 }, "admin");
    rooms.push(r);
    const room = matchMaker.getLocalRoomById(r.roomId) as unknown as BodyRoom;
    await waitFor(() => room.actors.has(r.sessionId));
    r.send("admin", { cmd: "unprotect" });
    await waitFor(() => !(me(r).flags & PF.PROTECTED));
    const deaths: { killerName: string }[] = [];
    r.onMessage("death", (m: { killerName: string }) => deaths.push(m));
    const at = lakePoint(30);
    r.send("admin", { cmd: "teleport", args: { x: at[0], y: at[1], z: at[2] } });
    await waitFor(() => !!(me(r).flags & PF.BURNING), 5000);
    const a = room.actors.get(r.sessionId)!;
    const before = a.state.hp;
    await waitFor(() => a.state.hp < before - a.state.maxHp * LAVA.wadePerSecond * 0.4, 5000);
    await waitFor(() => deaths.length > 0, 15_000);
    expect(deaths[0]!.killerName).toBe(LAVA.killerName);
  }, 40_000);

  it("burns a body left lingering in it, as it burns a connected player", async () => {
    game = await startServer();
    const r = await joinAs(game, "lava-leaver", "scoria", { starter: 0 }, "admin");
    const room = matchMaker.getLocalRoomById(r.roomId) as unknown as BodyRoom;
    await waitFor(() => room.actors.has(r.sessionId));
    r.send("admin", { cmd: "unprotect" });
    await waitFor(() => !(me(r).flags & PF.PROTECTED));
    const at = lakePoint(30);
    r.send("admin", { cmd: "teleport", args: { x: at[0], y: at[1], z: at[2] } });
    await waitFor(() => !!(me(r).flags & PF.BURNING), 5000);
    const sid = r.sessionId;
    await safeLeave(r); // a logout in the open: the body lingers 30 s
    await waitFor(() => room.lingering.has(sid), 5000);
    const body = room.lingering.get(sid)!.actor;
    const before = body.state.hp;
    await waitFor(() => body.dead || body.state.hp < before - body.state.maxHp * LAVA.wadePerSecond * 0.4, 5000);
    expect(body.state.flags & PF.BURNING).toBeTruthy();
  }, 40_000);

  it("leaves the Kilnborn unhurt in it and burns other creatures", async () => {
    game = await startServer();
    const r = await joinAs(game, "lava-keeper", "scoria", { starter: 0 }, "admin");
    rooms.push(r);
    const room = matchMaker.getLocalRoomById(r.roomId) as unknown as BodyRoom;
    await waitFor(() => room.actors.has(r.sessionId));
    const at = lakePoint(95);
    for (const kind of ["slagling", "woolback"]) r.send("npc", { cmd: "spawn", kind, x: at[0], y: at[1], z: at[2], level: 10, roam: 0, instant: true });
    const of = (id: string) => [...room.npcActors.values()].find((n) => NPC_DEFS[n.state.kind]!.id === id);
    await waitFor(() => !!of("slagling") && !!of("woolback"));
    const slag = of("slagling")!, sheep = of("woolback")!;
    const g = (n: typeof slag) => room.terrain.groundHeightAt(n.state.x, n.state.y, n.state.z);
    expect(lavaAt(scoria, sheep.state.x, sheep.state.y, sheep.state.z, g(sheep))).toBe(true);
    await waitFor(() => sheep.state.hp < sheep.state.maxHp, 5000);
    expect(slag.state.hp).toBe(slag.state.maxHp);
  }, 40_000);
});
