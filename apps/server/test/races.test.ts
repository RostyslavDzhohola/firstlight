// Open races (races.ts, content/races.ts, db/raceTimes.ts): the courses stand on good ground, two
// runners at once, rings in order, saved bests on the board, agents and test accounts never rank.

import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BODIES, BODY_IDS, createTerrain } from "@firstlight/shared";
import { RACE_COURSES, raceCourseOn, raceRingDirs } from "@firstlight/shared/content/races";
import { bossArena } from "@firstlight/shared/content/arenas";
import { inWalledZone } from "@firstlight/shared/planet/zones";
import { wildSiteAt } from "@firstlight/shared/planet/wildSites";
import { ensureAccount, markTestAccount, setDisplayName } from "../src/db/index.ts";
import { migrate } from "../src/db/schema.ts";
import { markAgentAccount } from "../src/db/agentAccounts.ts";
import { recordRaceTime, topRaceTimes } from "../src/db/raceTimes.ts";
import { memoryRecord, RACE_RULES, racesOf, resetMemoryRaceTimes } from "../src/world/races.ts";
import { raceBoards, raceBoardsChanged } from "../src/db/raceTimes.ts";
import { banUser, liftBan, unbanUser } from "../src/db/accounts.ts";
import { safeLeave, startServer } from "./helpers.ts";
import { bot, dropSocket, ground, harness, serverRoom, sleep, tpAndWait, until, type Bot } from "./quest-helpers.ts";

describe("race courses", () => {
  it("one per planet (Scoria too) and the moon, ids unique, on dry gentle ground clear of walls, sites and the arena", () => {
    expect(new Set(RACE_COURSES.map((c) => c.id)).size).toBe(RACE_COURSES.length);
    for (const id of ["arcadia", "hollowmere", "meridian", "lumen", "scoria"] as const) expect(raceCourseOn(id)).toBeTruthy();
    expect(raceCourseOn("portus")).toBeNull();
    for (const c of RACE_COURSES) {
      const t = createTerrain(c.body);
      const body = BODIES[c.body];
      const arena = bossArena(t);
      let prev: number | null = null;
      for (const d of raceRingDirs(c)) {
        const h = t.groundHeight(d[0], d[1], d[2]);
        const p = [d[0] * (body.radius + h), d[1] * (body.radius + h), d[2] * (body.radius + h)] as [number, number, number];
        expect(h, c.id).toBeGreaterThan(body.waterLevel + 0.5);
        expect(inWalledZone(body, ...p), c.id).toBe(false);
        expect(wildSiteAt(t, ...p, 4), c.id).toBeNull();
        if (arena) expect(Math.hypot(arena.centre[0] - p[0], arena.centre[1] - p[1], arena.centre[2] - p[2])).toBeGreaterThan(arena.radius + 20);
        if (prev !== null) expect(Math.abs(h - prev), c.id).toBeLessThan(8);
        prev = h;
      }
    }
    expect(BODY_IDS.every((id) => RACE_COURSES.filter((c) => c.body === id).length <= 1)).toBe(true);
  });

  it("the board keeps each account's best and leaves out agents, test accounts and the banned", () => {
    const db = new Database(":memory:");
    try {
      migrate(db);
      for (const u of ["a", "b", "agent", "tester"]) {
        ensureAccount(db, u);
        setDisplayName(db, u, u.toUpperCase());
      }
      markAgentAccount(db, "agent", "test");
      markTestAccount(db, "tester", "test");
      expect(recordRaceTime(db, "arcadia_loop", "a", "A", 60_000, 1)).toBe(true);
      expect(recordRaceTime(db, "arcadia_loop", "a", "A", 70_000, 2)).toBe(false); // slower: kept the best
      expect(recordRaceTime(db, "arcadia_loop", "a", "A", 55_000, 3)).toBe(true);
      recordRaceTime(db, "arcadia_loop", "b", "B", 58_000, 4);
      recordRaceTime(db, "arcadia_loop", "agent", "Bot", 10_000, 5);
      recordRaceTime(db, "arcadia_loop", "tester", "T", 11_000, 6);
      recordRaceTime(db, "meridian_loop", "b", "B", 1_000, 7);
      expect(topRaceTimes(db, "arcadia_loop")).toEqual([{ name: "A", ms: 55_000, at: 3 }, { name: "B", ms: 58_000, at: 4 }]);
    } finally {
      db.close();
    }
  });
});

describe("race boards go stale no longer", () => {
  it("a ban, its lifting and an unban move the boards' generation (every copy reads again)", () => {
    const db = new Database(":memory:");
    try {
      migrate(db);
      ensureAccount(db, "cheat");
      const g0 = raceBoards.generation;
      const id = banUser(db, { userId: "cheat", reason: "test" });
      expect(raceBoards.generation).toBe(g0 + 1);
      expect(liftBan(db, id)).toBe(true);
      expect(raceBoards.generation).toBe(g0 + 2);
      banUser(db, { userId: "cheat" });
      unbanUser(db, "cheat");
      expect(raceBoards.generation).toBe(g0 + 4);
    } finally {
      db.close();
    }
  });
});

describe("open races in a room", () => {
  const SCALE = RACE_RULES.timeScale;
  const TTL = RACE_RULES.boardTtlMs;
  beforeEach(async () => {
    resetMemoryRaceTimes();
    harness.game = await startServer();
  });
  afterEach(async () => {
    RACE_RULES.timeScale = SCALE;
    RACE_RULES.boardTtlMs = TTL;
    for (const r of harness.rooms.splice(0)) await safeLeave(r);
    await harness.game!.close();
  });

  const course = raceCourseOn("arcadia")!;
  const spots = raceRingDirs(course).map((d) => ground("arcadia", d));
  const races = (b: Bot) => (b.msgs.get("race") ?? []) as any[];
  const boards = (b: Bot) => (b.msgs.get("raceBoard") ?? []) as any[];

  /**
   * Move the body as accepted movement does (validated input, a Skipstep's path): the position the
   * room sees on its next tick, no teleport. An admin teleport is no way round the course (below).
   */
  async function step(b: Bot, p: readonly number[]) {
    const a = serverRoom(b).actors.get(b.id)!;
    a.state.x = a.lastX = p[0]!;
    a.state.y = a.lastY = p[1]!;
    a.state.z = a.lastZ = p[2]!;
    await sleep(70); // a room tick sees the step
  }

  async function run(b: Bot, from = 0, to = spots.length) {
    for (let i = from; i < to; i++) await step(b, spots[i]!);
  }

  it("two runners at once, rings in order only; the finish saves a best and the board updates for everyone", async () => {
    const a = await bot("runner_a", "arcadia");
    const c = await bot("runner_c", "arcadia");
    await until("board on join", () => boards(a).length > 0 && boards(c).length > 0);
    expect(boards(a)[0]).toMatchObject({ course: course.id, name: course.name, rows: [] });
    // Out of order: ring 3 first starts nothing.
    await step(a, spots[3]!);
    await sleep(80);
    expect(racesOf(serverRoom(a))!.runs.has(a.id)).toBe(false);
    await run(a, 0, 4);
    await run(c, 0, 2);
    expect(races(a).at(-1)).toMatchObject({ state: "running", next: 4, of: spots.length });
    expect(races(c).at(-1)).toMatchObject({ state: "running", next: 2 });
    // Skipping ring 4 keeps a at ring 4.
    await step(a, spots[6]!);
    await sleep(80);
    expect(racesOf(serverRoom(a))!.runs.get(a.id)!.next).toBe(4);
    await run(a, 4);
    await until("a finished", () => races(a).at(-1)?.state === "done");
    expect(races(a).at(-1)).toMatchObject({ best: true, ranked: true });
    expect(races(a).at(-1).ms).toBeGreaterThan(0);
    await until("c sees the board", () => boards(c).some((m) => m.rows.length === 1));
    expect(boards(c).at(-1).rows[0].name).toBe("runner_a");
    await run(c, 2);
    await until("c finished", () => races(c).at(-1)?.state === "done");
    await until("board has two", () => boards(a).at(-1).rows.length === 2);
  });

  it("an agent's run is timed and on the session board, but never saved to the people's board", async () => {
    const a = await bot("agentish", "arcadia");
    serverRoom(a).actors.get(a.id)!.identity.agent = true;
    await run(a);
    await until("finished", () => races(a).at(-1)?.state === "done");
    expect(races(a).at(-1)).toMatchObject({ ranked: false, best: false });
    await until("session board", () => boards(a).some((m) => m.session.length === 1));
    expect(boards(a).at(-1).rows).toEqual([]);
    expect(boards(a).at(-1).session[0]).toMatchObject({ name: "agentish", agent: true });
  });

  it("the course's limit calls a run off", async () => {
    RACE_RULES.timeScale = 0.005; // 0.75 s
    const a = await bot("slowpoke", "arcadia");
    await run(a, 0, 2);
    await sleep(900);
    await step(a, spots[2]!);
    await until("failed", () => races(a).at(-1)?.state === "failed");
    expect(races(a).at(-1).reason).toBe("time");
  });

  it("a late handler asks with raceSync (its run, or idle, and the board); a run a dropped socket ended reads idle on reconnect", async () => {
    const a = await bot("sync_runner", "arcadia");
    const n0 = boards(a).length;
    a.send("raceSync", {});
    await until("sync answered", () => boards(a).length > n0 && races(a).length > 0);
    expect(races(a).at(-1)).toMatchObject({ course: course.id, state: "idle" });
    await run(a, 0, 3);
    expect(races(a).at(-1)).toMatchObject({ state: "running", next: 3 });
    a.send("raceSync", {});
    await until("running on sync", () => races(a).filter((m) => m.state === "running" && m.next === 3).length >= 2);
    const back = await dropSocket(a);
    expect(racesOf(serverRoom(a))!.runs.has(a.id)).toBe(false);
    const a2 = await back();
    await until("idle on reconnect", () => races(a2).at(-1)?.state === "idle");
    await until("board on reconnect", () => boards(a2).length > 0);
  });

  it("a server teleport is no way round: mid-run it voids the run, onto the start ring it starts nothing; a Skipstep's own path counts", async () => {
    const a = await bot("warper", "arcadia");
    const sys = () => racesOf(serverRoom(a))!;
    await run(a, 0, 2);
    expect(sys().runs.get(a.id)?.next).toBe(2);
    // An admin teleport onto ring 2 (and on): the run is void, nothing passed.
    await tpAndWait(a, spots[2]!);
    await until("void", () => races(a).at(-1)?.state === "failed");
    expect(races(a).at(-1)).toMatchObject({ reason: "moved", next: 2 });
    expect(sys().runs.has(a.id)).toBe(false);
    // Teleported across the start ring (from ring 2 to 8 m past it): no path led through it, so no run starts.
    const s0 = spots[0]!, s2 = spots[2]!;
    const away = [s0[0] - s2[0], s0[1] - s2[1], s0[2] - s2[2]];
    const k = 8 / Math.hypot(away[0]!, away[1]!, away[2]!);
    const past = serverRoom(a).snapToGround([s0[0] + away[0]! * k, s0[1] + away[1]! * k, s0[2] + away[2]! * k]);
    await tpAndWait(a, past);
    await sleep(150);
    expect(sys().runs.has(a.id)).toBe(false);
    // Walking into it does.
    await step(a, spots[0]!);
    expect(sys().runs.get(a.id)?.next).toBe(1);
    // A Skipstep is movement along a checked path, not a relocation.
    const body = serverRoom(a).actors.get(a.id)!;
    const before = body.relocations ?? 0;
    a.send("admin", { cmd: "level", args: { level: 9 } });
    a.send("admin", { cmd: "spells", args: { refill: true } });
    a.send("admin", { cmd: "unprotect" }); // the arrival shield refuses spells
    await sleep(150);
    const from = [body.state.x, body.state.y, body.state.z];
    const to = spots[1]!;
    const d = [to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!];
    const dl = Math.hypot(d[0]!, d[1]!, d[2]!);
    a.send("cast", { spell: "skipstep", dx: d[0]! / dl, dy: d[1]! / dl, dz: d[2]! / dl });
    await until("blinked", () => Math.hypot(body.state.x - from[0]!, body.state.y - from[1]!, body.state.z - from[2]!) > 3);
    await sleep(120);
    expect(body.relocations ?? 0).toBe(before);
    expect(sys().runs.has(a.id)).toBe(true); // the blink didn't void the run
  });

  it("a room's saved board follows bests set in other copies and bans (the generation) and ages out; its session board stays its own", async () => {
    const a = await bot("board_watch", "arcadia");
    await until("board on join", () => boards(a).length > 0);
    // Another world copy saves a best: this copy reads the board again within a second.
    memoryRecord(course.id, "elsewhere", "Elsewhere", 61_000, Date.now());
    raceBoardsChanged();
    await until("another copy's best", () => boards(a).at(-1)?.rows.some((r: any) => r.name === "Elsewhere"), 4000);
    expect(boards(a).at(-1).session).toEqual([]); // that copy's session is its own
    // Without a word (an expired ban, a mark): the board's lifetime brings it in.
    RACE_RULES.boardTtlMs = 300;
    memoryRecord(course.id, "quiet", "Quiet", 62_000, Date.now());
    await until("aged out and read again", () => boards(a).at(-1)?.rows.some((r: any) => r.name === "Quiet"), 4000);
  });

  it("an admin's sandbox run is timed but never ranked or saved to the real board", async () => {
    // Into the sandbox as the client does it (admin-mode.test.ts): ask, leave, join the private copy.
    const real = await bot("sandboxed_runner", "arcadia");
    real.send("admin", { cmd: "adminmode", args: { action: "sandbox" } });
    await until("sandbox go-ahead", () => real.count("sandbox") > 0);
    await safeLeave(real.room);
    const a = await bot("sandboxed_runner", "arcadia", "admin", { sandbox: true }, false);
    await until("in the sandbox", () => a.you.adminMode?.sandbox === true && !!serverRoom(a).sandbox);
    await run(a);
    await until("finished", () => races(a).at(-1)?.state === "done");
    expect(races(a).at(-1)).toMatchObject({ ranked: false, best: false });
    expect(boards(a).at(-1).rows).toEqual([]);
  });
});
