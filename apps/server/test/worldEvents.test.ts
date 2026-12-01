// World events (worldEvents.ts, content/worldEvents.ts): SDK bots against the real in-process server.
// Event clocks run at WORLD_EVENT_RULES.timeScale, shrunk here and restored after each test.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BODIES, BODY_IDS, createTerrain, type BodyId } from "@firstlight/shared";
import { NPC_INDEX } from "@firstlight/shared/content/npcs";
import { bossArena } from "@firstlight/shared/content/arenas";
import { WORLD_EVENT_BODIES, worldEventCoins, worldEventKinds, worldEventXp } from "@firstlight/shared/content/worldEvents";
import { nearSafeZone } from "@firstlight/shared/planet/zones";
import { dealDamage } from "../src/world/combat.ts";
import { MODE } from "../src/world/npc/npc.ts";
import { npcSystemOf } from "../src/world/npc/index.ts";
import { WORLD_EVENT_RULES, worldEventsOf } from "../src/world/worldEvents.ts";
import { PAYOUT_RETRY } from "../src/world/npc/payouts.ts";
import { safeLeave, startServer } from "./helpers.ts";
import { bot, dropSocket, harness, me, serverRoom, sleep, tpAndWait, until, type Bot } from "./quest-helpers.ts";

const SAVED = structuredClone(WORLD_EVENT_RULES);
function restore() {
  Object.assign(WORLD_EVENT_RULES, structuredClone(SAVED));
}

beforeEach(async () => {
  restore();
  WORLD_EVENT_RULES.firstAfterS = 3600; // nothing starts on its own unless a test asks
  harness.game = await startServer();
});
afterEach(async () => {
  restore();
  for (const r of harness.rooms.splice(0)) await safeLeave(r);
  await harness.game!.close();
});

const events = (b: Bot) => (b.msgs.get("worldEvent") ?? []) as any[];
const lastEvent = (b: Bot) => events(b).at(-1);
const snapshots = (b: Bot) => (b.msgs.get("worldEvents") ?? []) as { events: any[] }[];
const sys = (b: Bot) => worldEventsOf(serverRoom(b))!;
const actor = (b: Bot) => serverRoom(b).actors.get(b.id)!;

/** Kill every creature an event raised (as `b`), once they are past their spawn. */
async function clear(b: Bot, ids: Iterable<string>) {
  const room = serverRoom(b);
  const npcs = npcSystemOf(room)!;
  for (const id of [...ids]) {
    const n = npcs.npcs.get(id);
    if (!n || n.dead) continue;
    await until(`${id} past its spawn`, () => n.mode !== MODE.SPAWN, 4000);
    for (let i = 0; i < 40 && !n.dead; i++) dealDamage(room.host, actor(b), n, 5000, false);
    expect(n.dead).toBe(true);
  }
}

describe("world events: content", () => {
  it("every body without a row has none; every creature named exists; Portus has none", () => {
    for (const id of BODY_IDS) {
      const row = WORLD_EVENT_BODIES[id];
      if (!row) {
        expect(worldEventKinds(id)).toEqual([]);
        continue;
      }
      for (const k of [...row.guards, ...row.waves]) expect(NPC_INDEX.has(k), k).toBe(true);
      for (const kind of row.kinds) expect(row.flavour[kind]?.name, `${id} ${kind}`).toBeTruthy();
    }
    expect(worldEventKinds("portus")).toEqual([]);
    expect(worldEventXp("surge", 10)).toBeGreaterThan(0);
    expect(worldEventCoins("skyfall", 10)).toBeGreaterThan(0);
  });

  it("never picks a spot in or near a safe zone or the boss arena, on every body with events", async () => {
    const bodies = BODY_IDS.filter((id) => worldEventKinds(id).length);
    for (const id of bodies) {
      const b = await bot(`spot_${id}`, id as BodyId);
      const s = sys(b);
      let seed = 7;
      s.rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      const body = BODIES[id];
      const arena = bossArena(createTerrain(id));
      let found = 0;
      for (let i = 0; i < 25; i++) {
        const spot = s.pickSpot(i % 2 === 0 && worldEventKinds(id).includes("herd"));
        if (!spot) continue;
        found++;
        for (const p of [spot.pos, ...(spot.to ? [spot.to] : [])]) {
          expect(nearSafeZone(body, p[0], p[1], p[2], WORLD_EVENT_RULES.safeMargin - 1)).toBe(false);
          if (arena) expect(Math.hypot(arena.centre[0] - p[0], arena.centre[1] - p[1], arena.centre[2] - p[2])).toBeGreaterThan(arena.radius);
        }
      }
      expect(found, id).toBeGreaterThan(15);
      await safeLeave(b.room);
    }
  }, 60_000);
});

describe("world events: the scheduler", () => {
  it("starts one on its own clock while someone is there, tells everyone, and tells a late arrival on join", async () => {
    WORLD_EVENT_RULES.timeScale = 0.01;
    WORLD_EVENT_RULES.firstAfterS = 100; // 1 s
    const a = await bot("sched_a", "arcadia");
    const c = await bot("sched_b", "arcadia");
    await until("an event started", () => events(a).length > 0 && events(c).length > 0, 8000);
    const e = lastEvent(a);
    expect(["skyfall", "surge", "herd"]).toContain(e.kind);
    expect(e.name).toBeTruthy();
    expect(e.near).toBeTruthy();
    expect(a.toasts.some((t) => t.includes(e.name))).toBe(true);
    const late = await bot("sched_late", "arcadia");
    await until("late arrival told", () => snapshots(late).some((m) => m.events.some((x: any) => x.id === e.id)));
  });

  it("a late handler asks for the snapshot; a reconnect's snapshot replaces the set (an event that ended meanwhile is gone)", async () => {
    WORLD_EVENT_RULES.timeScale = 0.02;
    WORLD_EVENT_RULES.lingerS = 0.5; // a finished marker goes after 25 ms
    const a = await bot("snap_a", "arcadia");
    a.send("admin", { cmd: "worldEvent", args: { start: "surge" } });
    await until("started", () => lastEvent(a)?.state === "waiting");
    const id = lastEvent(a).id;
    const n0 = snapshots(a).length;
    a.send("worldEventSync", {});
    await until("snapshot on request", () => snapshots(a).length > n0);
    expect(snapshots(a).at(-1)!.events.map((x: any) => x.id)).toEqual([id]);
    // Gone while the socket is down: the reconnect hears a set without it.
    const back = await dropSocket(a);
    sys(a).onAdmin(actor(a), "worldEvent", { end: true });
    await until("dropped from the room's set", () => sys(a).events.size === 0, 4000);
    const b = await back();
    await until("snapshot on reconnect", () => snapshots(b).length > 0);
    expect(snapshots(b).at(-1)!.events).toEqual([]);
  });

  it("a skyfall nobody comes to lands, waits, and ends as gone with its guards dissolved and nobody paid", async () => {
    WORLD_EVENT_RULES.timeScale = 0.02; // fall 0.4 s, wait 6 s
    const a = await bot("sky_gone", "arcadia");
    a.send("admin", { cmd: "worldEvent", args: { start: "skyfall" } });
    await until("falling", () => lastEvent(a)?.state === "falling");
    expect(lastEvent(a).from).toHaveLength(3);
    await until("landed", () => lastEvent(a)?.state === "live");
    const ev = [...sys(a).events.values()][0]!;
    const guards = [...ev.npcs];
    expect(guards.length).toBe(WORLD_EVENT_BODIES.arcadia!.guards.length);
    const xp0 = a.you.xp;
    await until("gone", () => lastEvent(a)?.state === "gone", 12_000);
    const npcs = npcSystemOf(serverRoom(a))!;
    expect(guards.every((id) => !npcs.npcs.get(id) || npcs.npcs.get(id)!.dead)).toBe(true);
    expect(a.you.xp).toBe(xp0);
    expect(lastEvent(a).xp).toBeUndefined();
  });
});

describe("world events: payouts", () => {
  it("skyfall: two players clear the guards; both get the share; one who left mid-way is not paid and breaks nothing", async () => {
    WORLD_EVENT_RULES.timeScale = 0.05;
    const a = await bot("sky_a", "arcadia");
    const c = await bot("sky_b", "arcadia");
    const gone = await bot("sky_leaver", "arcadia");
    a.send("admin", { cmd: "worldEvent", args: { start: "skyfall" } });
    await until("landed", () => lastEvent(a)?.state === "live", 8000);
    const ev = [...sys(a).events.values()][0]!;
    for (const b of [a, c, gone]) {
      await tpAndWait(b, ev.pos);
      b.send("admin", { cmd: "unprotect" });
    }
    await sleep(150);
    await safeLeave(gone.room); // leaving changes nothing but who can be paid
    const before = { a: a.you.xp, c: c.you.xp, ac: a.you.coins };
    const guards = [...ev.npcs];
    await clear(a, guards.slice(0, 2));
    await clear(c, guards.slice(2));
    await until("done", () => lastEvent(a)?.state === "done" && lastEvent(c)?.state === "done");
    await until("shares", () => lastEvent(a)?.xp !== undefined && lastEvent(c)?.xp !== undefined); // each after its save commits
    const xp = worldEventXp("skyfall", ev.level);
    expect(lastEvent(a)).toMatchObject({ xp, coins: worldEventCoins("skyfall", ev.level), progress: guards.length, goal: guards.length });
    await until("paid", () => a.you.coins !== before.ac && c.you.xp !== before.c);
    expect(a.you.coins).toBe(before.ac + worldEventCoins("skyfall", ev.level));
    expect(lastEvent(c).xp).toBe(xp);
    expect(c.toasts.some((t) => t.includes("your share"))).toBe(true);
    // Guards paid nothing on their own (event creatures): only the share moved the purse.
    expect(a.you.coins - before.ac).toBe(worldEventCoins("skyfall", ev.level));
  });

  it("surge: waits for someone, then waves grow with the players inside; clearing them pays all inside", async () => {
    WORLD_EVENT_RULES.timeScale = 0.05;
    WORLD_EVENT_RULES.surge.waves = 2;
    const a = await bot("surge_a", "hollowmere");
    const c = await bot("surge_b", "hollowmere");
    a.send("admin", { cmd: "worldEvent", args: { start: "surge" } });
    await until("waiting", () => lastEvent(a)?.state === "waiting");
    const ev = [...sys(a).events.values()][0]!;
    await sleep(300);
    expect(ev.state).toBe("waiting"); // nobody in the ring: nothing spawns
    expect(ev.npcs.size).toBe(0);
    // Both step in within one tick (one admin teleport after the other could let the first wave rise for one).
    for (const b of [a, c]) serverRoom(b).relocate(actor(b), ev.pos);
    for (const b of [a, c]) b.send("admin", { cmd: "unprotect" });
    await until("live", () => lastEvent(a)?.state === "live" && ev.wave === 1);
    // Two inside: base + perPlayer × 2.
    expect(ev.npcs.size).toBe(Math.min(WORLD_EVENT_RULES.surge.cap, WORLD_EVENT_RULES.surge.base + 2 * WORLD_EVENT_RULES.surge.perPlayer));
    expect(lastEvent(a).inside).toBe(2);
    await clear(a, ev.npcs);
    await until("second wave", () => ev.wave === 2, 8000);
    await clear(c, [...ev.npcs].filter((id) => !npcSystemOf(serverRoom(a))!.npcs.get(id)?.dead));
    await until("done", () => lastEvent(a)?.state === "done" && lastEvent(c)?.state === "done", 8000);
    await until("shares", () => lastEvent(a)?.xp !== undefined && lastEvent(c)?.xp !== undefined);
    expect(lastEvent(a).xp).toBe(worldEventXp("surge", ev.level));
    expect(lastEvent(c).xp).toBe(worldEventXp("surge", ev.level));
  });

  it("a share whose save fails is retried from the payout queue and paid once, after it commits", async () => {
    WORLD_EVENT_RULES.timeScale = 0.05;
    WORLD_EVENT_RULES.surge.waves = 1;
    const retry = [...PAYOUT_RETRY.delaysMs];
    PAYOUT_RETRY.delaysMs = [150, 300, 450];
    try {
      const a = await bot("surge_retry", "arcadia");
      a.send("admin", { cmd: "worldEvent", args: { start: "surge" } });
      await until("waiting", () => lastEvent(a)?.state === "waiting");
      const ev = [...sys(a).events.values()][0]!;
      await tpAndWait(a, ev.pos);
      a.send("admin", { cmd: "unprotect" });
      await until("live", () => ev.wave === 1);
      const room = serverRoom(a);
      const save = room.saveActor.bind(room);
      let failures = 0;
      room.saveActor = ((x: Parameters<typeof save>[0]) => {
        if (failures < 1) {
          failures++;
          throw new Error("disk I/O error (test)");
        }
        return save(x);
      }) as typeof room.saveActor;
      const before = { xp: actor(a).char.xp, coins: actor(a).char.coins };
      await clear(a, ev.npcs);
      await until("done", () => events(a).some((m) => m.state === "done"), 8000);
      await until("paid after the retry", () => events(a).some((m) => m.state === "done" && m.xp !== undefined), 4000);
      expect(failures).toBe(1);
      expect(actor(a).char.coins - before.coins).toBe(worldEventCoins("surge", ev.level));
      await sleep(1200); // past every retry: never paid twice
      expect(events(a).filter((m) => m.xp !== undefined)).toHaveLength(1);
      expect(actor(a).char.coins - before.coins).toBe(worldEventCoins("surge", ev.level));
      room.saveActor = save;
    } finally {
      PAYOUT_RETRY.delaysMs = retry;
    }
  });

  it("herd: its marker follows the herd as it walks (2 m from what was last told)", async () => {
    WORLD_EVENT_RULES.timeScale = 0.25; // 6 m/s: 1.5 m a step, under the 2 m the marker moves by
    const a = await bot("herd_marker", "meridian");
    a.send("admin", { cmd: "worldEvent", args: { start: "herd" } });
    await until("live", () => lastEvent(a)?.kind === "herd" && lastEvent(a)?.state === "live");
    const n0 = events(a).length;
    await sleep(1500);
    const moves = events(a).slice(n0).filter((m) => m.state === "live").map((m) => m.pos.join(","));
    expect(new Set(moves).size).toBeGreaterThanOrEqual(2);
  });

  it("surge: everyone walking out of the ring fails it after the grace, dissolving the wave", async () => {
    WORLD_EVENT_RULES.timeScale = 0.05; // grace 0.75 s
    const a = await bot("surge_quit", "arcadia");
    a.send("admin", { cmd: "worldEvent", args: { start: "surge" } });
    await until("waiting", () => lastEvent(a)?.state === "waiting");
    const ev = [...sys(a).events.values()][0]!;
    const start = [me(a).x, me(a).y, me(a).z];
    await tpAndWait(a, ev.pos);
    await until("live", () => ev.wave === 1);
    const wave = [...ev.npcs];
    await tpAndWait(a, start);
    await until("failed", () => lastEvent(a)?.state === "failed", 6000);
    const npcs = npcSystemOf(serverRoom(a))!;
    expect(wave.every((id) => !npcs.npcs.get(id) || npcs.npcs.get(id)!.dead)).toBe(true);
  });

  it("herd: walks toward its goal with wolves behind; unattended the wolves thin it and it fails", async () => {
    WORLD_EVENT_RULES.timeScale = 0.05;
    WORLD_EVENT_RULES.herd.biteS = 4; // 0.2 s per bite
    const a = await bot("herd_watch", "meridian");
    a.send("admin", { cmd: "worldEvent", args: { start: "herd" } });
    await until("live", () => lastEvent(a)?.state === "live" && lastEvent(a).kind === "herd");
    const ev = [...sys(a).events.values()][0]!;
    expect(ev.herd.length).toBe(WORLD_EVENT_RULES.herd.size);
    expect(ev.npcs.size).toBe(WORLD_EVENT_RULES.herd.wolves);
    expect(lastEvent(a).to).toHaveLength(3);
    await until("failed", () => lastEvent(a)?.state === "failed", 8000);
    expect(ev.progress).toBeLessThan(WORLD_EVENT_RULES.herd.keep);
  });

  it("herd: kill the wolves and it arrives; everyone near the herd is paid", async () => {
    WORLD_EVENT_RULES.timeScale = 0.03; // the 113 s walk takes ~3.4 s
    WORLD_EVENT_RULES.herd.biteS = 400; // no bites while we deal with the wolves
    const a = await bot("herd_guard", "arcadia");
    a.send("admin", { cmd: "worldEvent", args: { start: "herd" } });
    await until("live", () => lastEvent(a)?.kind === "herd" && lastEvent(a)?.state === "live");
    const ev = [...sys(a).events.values()][0]!;
    await tpAndWait(a, ev.pos); // out of the pad's safe ring: from there nobody can hurt anything
    a.send("admin", { cmd: "unprotect" });
    await sleep(100);
    await clear(a, ev.npcs);
    // Stand by the herd's goal for the arrival.
    await tpAndWait(a, ev.to!);
    await until("done", () => lastEvent(a)?.state === "done", 10_000);
    expect(ev.progress).toBeGreaterThanOrEqual(WORLD_EVENT_RULES.herd.keep);
    await until("share", () => lastEvent(a)?.xp !== undefined);
    expect(lastEvent(a).xp).toBe(worldEventXp("herd", ev.level));
  });
});
