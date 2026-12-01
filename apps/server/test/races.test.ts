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
import { RACE_RULES, racesOf, resetMemoryRaceTimes } from "../src/world/races.ts";
import { safeLeave, startServer } from "./helpers.ts";
import { bot, ground, harness, serverRoom, sleep, tpAndWait, until, type Bot } from "./quest-helpers.ts";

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

describe("open races in a room", () => {
  const SCALE = RACE_RULES.timeScale;
  beforeEach(async () => {
    resetMemoryRaceTimes();
    harness.game = await startServer();
  });
  afterEach(async () => {
    RACE_RULES.timeScale = SCALE;
    for (const r of harness.rooms.splice(0)) await safeLeave(r);
    await harness.game!.close();
  });

  const course = raceCourseOn("arcadia")!;
  const spots = raceRingDirs(course).map((d) => ground("arcadia", d));
  const races = (b: Bot) => (b.msgs.get("race") ?? []) as any[];
  const boards = (b: Bot) => (b.msgs.get("raceBoard") ?? []) as any[];

  async function run(b: Bot, from = 0, to = spots.length) {
    for (let i = from; i < to; i++) {
      await tpAndWait(b, spots[i]!);
      await sleep(70); // a room tick sees the step
    }
  }

  it("two runners at once, rings in order only; the finish saves a best and the board updates for everyone", async () => {
    const a = await bot("runner_a", "arcadia");
    const c = await bot("runner_c", "arcadia");
    await until("board on join", () => boards(a).length > 0 && boards(c).length > 0);
    expect(boards(a)[0]).toMatchObject({ course: course.id, name: course.name, rows: [] });
    // Out of order: ring 3 first starts nothing.
    await tpAndWait(a, spots[3]!);
    await sleep(150);
    expect(racesOf(serverRoom(a))!.runs.has(a.id)).toBe(false);
    await run(a, 0, 4);
    await run(c, 0, 2);
    expect(races(a).at(-1)).toMatchObject({ state: "running", next: 4, of: spots.length });
    expect(races(c).at(-1)).toMatchObject({ state: "running", next: 2 });
    // Skipping ring 4 keeps a at ring 4.
    await tpAndWait(a, spots[6]!);
    await sleep(150);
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
    await tpAndWait(a, spots[2]!);
    await until("failed", () => races(a).at(-1)?.state === "failed");
    expect(races(a).at(-1).reason).toBe("time");
  });
});
