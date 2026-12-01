// Open races (lane worlds, 2026-11-23; content/races.ts): the body's standing ring course, run by
// anyone at any time, several at once. Each room tick every player's feet move along a segment;
// passing the first ring starts their clock, the rings fall in order (ringJudge.ts, as the race
// missions judge them), the last one stops it. Dying, leaving, a dropped socket, being put
// somewhere by the server (BodyRoom.relocate: a teleport, fast travel) or the course's limit ends a run. A finished run by a person (not an agent, test account or load bot) is saved
// as their best on the course if it beats it (game.db race_time, migration 15); the board (saved
// best times, and this copy's session bests) goes to everyone on the body when it changes. Each copy
// reads the saved board again when another copy's best or a ban changes it, and at least every
// RACE_RULES.boardTtlMs; the session bests stay this copy's own.
// Runs pay nothing: the clock and the board are the prize.

import { z } from "zod";
import { BODIES } from "@firstlight/shared";
import { RACE_RING_LIFT, raceCourseOn, raceRingPositions, type RaceCourse } from "@firstlight/shared/content/races";
import type { RaceBoardMsg, RaceMsg } from "@firstlight/shared/net/protocol";
import { PF } from "@firstlight/shared/net/schema";
import { actorPos, type PlayerActor } from "./actors.ts";
import type { BodyRoom } from "./BodyRoom.ts";
import { gameDb, type Db } from "../db/game-db.ts";
import { raceBoards, raceBoardsChanged, recordRaceTime, topRaceTimes, type RaceRow } from "../db/raceTimes.ts";
import { isTestAccount } from "../db/testAccounts.ts";
import { emitGameEvent } from "./events.ts";
import type { V3 } from "./geometry.ts";
import { ringCentre, ringPassed, ringPassedAt } from "./ringJudge.ts";
import type { RoomSystem } from "./systems.ts";

export const RACE_RULES = {
  /** Scales the course's time limit (tests shrink it). */
  timeScale: 1,
  /** Board lengths. */
  boardRows: 10,
  sessionRows: 5,
  /** The session's bests are kept for at most this many accounts. */
  sessionKept: 200,
  /**
   * A room's copy of the saved board is read again after this long (ms), or at once when
   * raceTimes.raceBoards moves (a best in another copy, a ban). Rooms check once a second.
   */
  boardTtlMs: 30_000,
};

interface Run {
  next: number;
  startedAt: number;
  deadline: number;
}

/** game.db when the server opened one; null in tests and dev without accounts (the memory board below). */
function openDb(): Db | null {
  try {
    return gameDb();
  } catch {
    return null;
  }
}

function safeIsTest(db: Db, userId: string): boolean {
  try {
    return isTestAccount(db, userId);
  } catch {
    return false;
  }
}

/** Without game.db: best times per course in memory, for this process (tests, dev without accounts). */
const memoryTimes = new Map<string, Map<string, RaceRow>>();
export function memoryRecord(course: string, userId: string, name: string, ms: number, now: number): boolean {
  let m = memoryTimes.get(course);
  if (!m) memoryTimes.set(course, (m = new Map()));
  const had = m.get(userId);
  if (had && had.ms <= ms) return false;
  m.set(userId, { name, ms, at: now });
  return true;
}
function memoryTop(course: string, limit: number): RaceRow[] {
  return [...(memoryTimes.get(course)?.values() ?? [])].sort((a, b) => a.ms - b.ms || a.at - b.at).slice(0, limit);
}
/** Tests: forget the memory board. */
export function resetMemoryRaceTimes() {
  memoryTimes.clear();
}

const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

export class RaceSystem implements RoomSystem {
  readonly room: BodyRoom;
  readonly course: RaceCourse;
  /** Ring centres (already lifted over the ground). */
  readonly rings: V3[];
  private readonly centre: V3;
  private readonly reach: number;
  readonly runs = new Map<string, Run>();
  private readonly lastPos = new Map<string, V3>();
  /** Session id → `relocations` at the last tick: a change means the server put the body somewhere. */
  private readonly placed = new Map<string, number>();
  private board: RaceRow[] = [];
  /** When the board was read, at which raceBoards.generation, and the last board check. */
  private boardAt = 0;
  private boardGen = -1;
  private boardCheckAt = 0;
  /** This copy's best per account since it opened. */
  private readonly session = new Map<string, { name: string; ms: number; agent: boolean }>();

  constructor(room: BodyRoom, course: RaceCourse) {
    this.room = room;
    this.course = course;
    const t = room.terrain;
    // Ring centres RACE_RING_LIFT over the shared terrain's ground, where the client draws them.
    this.rings = raceRingPositions(course, (x, y, z) => t.groundHeight(x, y, z)) as V3[];
    const c: V3 = [0, 0, 0];
    for (const r of this.rings) for (let i = 0; i < 3; i++) c[i] += r[i]! / this.rings.length;
    this.centre = c;
    this.reach = Math.max(...this.rings.map((r) => dist(r, c))) + 60;
    this.refreshBoard(Date.now(), true);
    // Late handlers (the browser registers its own after the join, F12 review S8) and reconnects ask again.
    room.onMessage("raceSync", z.object({}).passthrough().optional(), (c) => {
      const a = room.actors.get(c.sessionId);
      if (a) this.syncTo(a);
    });
  }

  /**
   * Read the saved board again when it may be out of date (`force`, another copy's best or a ban moved
   * the generation, or it is older than boardTtlMs). True when its rows changed. The session
   * standings are this copy's own and never read.
   */
  private refreshBoard(now: number, force = false): boolean {
    if (!force && this.boardGen === raceBoards.generation && now - this.boardAt < RACE_RULES.boardTtlMs) return false;
    const gen = raceBoards.generation;
    const rows = this.readBoard();
    this.boardAt = now;
    this.boardGen = gen;
    const same = rows.length === this.board.length && rows.every((r, i) => r.name === this.board[i]!.name && r.ms === this.board[i]!.ms);
    this.board = rows;
    return !same;
  }

  /** Your run (or `idle`: none) and the board, as they stand now. */
  syncTo(a: PlayerActor) {
    this.refreshBoard(Date.now());
    const run = this.runs.get(a.id);
    a.client.send("race", run ? this.msg(run, "running") : this.msg({ next: 0, startedAt: 0, deadline: 0 }, "idle"));
    a.client.send("raceBoard", this.boardMsg());
  }

  private readBoard(): RaceRow[] {
    const db = openDb();
    if (!db) return memoryTop(this.course.id, RACE_RULES.boardRows);
    try {
      return topRaceTimes(db, this.course.id, RACE_RULES.boardRows);
    } catch {
      return [];
    }
  }

  boardMsg(): RaceBoardMsg {
    const session = [...this.session.values()].sort((a, b) => a.ms - b.ms).slice(0, RACE_RULES.sessionRows);
    return {
      course: this.course.id, name: this.course.name,
      rows: this.board.map((r) => ({ name: r.name, ms: r.ms })),
      session: session.map((s) => ({ name: s.name, ms: s.ms, ...(s.agent ? { agent: true } : {}) })),
    };
  }

  private msg(run: Run, state: RaceMsg["state"], extra: Partial<RaceMsg> = {}): RaceMsg {
    return { course: this.course.id, state, next: run.next, of: this.rings.length, startedAt: run.startedAt, limitMs: this.limitMs(), ...extra };
  }

  private limitMs(): number {
    return Math.max(1, Math.round(this.course.limitS * 1000 * RACE_RULES.timeScale));
  }

  tick(_dtMs: number, now: number) {
    if (now - this.boardCheckAt >= 1000) {
      this.boardCheckAt = now;
      if (this.refreshBoard(now)) this.room.broadcast("raceBoard", this.boardMsg());
    }
    const radius = this.course.radius;
    const lift = 0; // the ring centres are lifted already, and so is the feet path (up())
    for (const a of this.room.actors.values()) {
      const p = actorPos(a);
      const prev = this.lastPos.get(a.id);
      this.lastPos.set(a.id, p);
      const run = this.runs.get(a.id);
      // Put somewhere by the server (an admin teleport, fast travel, a quest's teleport) since the last
      // tick: no path led there, so the step across it passes no ring and a run in progress is void.
      // A Skipstep isn't one: its straight path is the segment, judged like any other.
      const placed = a.relocations ?? 0;
      const was = this.placed.get(a.id);
      this.placed.set(a.id, placed);
      if (was !== undefined && was !== placed) {
        if (run) this.fail(a, run, "moved");
        continue;
      }
      if (a.dead || a.state.flags & PF.LINGER) {
        if (run) this.fail(a, run, a.dead ? "died" : "left");
        continue;
      }
      if (!prev) continue;
      if (!run && dist(p, this.centre) > this.reach) continue;
      const pts: V3[] = [this.up(prev), this.up(p)];
      if (run && now > run.deadline) {
        this.fail(a, run, "time");
        continue;
      }
      if (!run) {
        if (!ringPassed(this.rings[0]!, pts[0]!, pts[1]!, radius, lift)) continue;
        const r: Run = { next: 1, startedAt: now, deadline: now + this.limitMs() };
        this.runs.set(a.id, r);
        a.client.send("race", this.msg(r, "running"));
        a.client.send("toast", { text: `${this.course.name}: go! ${this.rings.length - 1} rings to the finish`, kind: "info" });
        continue;
      }
      let seg = 1;
      let moved = false;
      while (run.next < this.rings.length) {
        const at = ringPassedAt(this.rings[run.next]!, pts, seg, radius, lift);
        if (at < 0) break;
        seg = at;
        run.next++;
        moved = true;
      }
      if (!moved) continue;
      if (run.next >= this.rings.length) this.finish(a, run, now);
      else a.client.send("race", this.msg(run, "running"));
    }
  }

  /** Feet lifted to ring height (RACE_RING_LIFT). */
  private up(v: V3): V3 {
    return ringCentre(v, RACE_RING_LIFT);
  }

  private finish(a: PlayerActor, run: Run, now: number) {
    this.runs.delete(a.id);
    const ms = now - run.startedAt;
    const id = a.identity;
    const db = openDb();
    // Agents, our test accounts (by the flag, or marked in game.db like these journeys' guests), load
    // bots and an admin's sandbox (a private copy whose runs must never touch the real board) never rank.
    const sandbox = !!this.room.sandbox || !!a.sandbox;
    const ranked = !sandbox && !id.agent && !id.test && !id.loadtest && !(db && safeIsTest(db, id.userId));
    let best = false;
    if (ranked) {
      try {
        best = db ? recordRaceTime(db, this.course.id, id.userId, a.state.name, ms, now) : memoryRecord(this.course.id, id.userId, a.state.name, ms, now);
      } catch {
        best = false; // not saved: the session board still has it
      }
    }
    const mine = this.session.get(id.userId);
    let changed = false;
    if (!id.loadtest && !id.test && (ranked || id.agent) && (!mine || ms < mine.ms)) {
      this.session.set(id.userId, { name: a.state.name, ms, agent: !!id.agent });
      if (this.session.size > RACE_RULES.sessionKept) {
        // Bounded: the slowest goes (the board shows the fastest few).
        const slowest = [...this.session].sort((x, y) => y[1].ms - x[1].ms)[0]!;
        this.session.delete(slowest[0]);
      }
      changed = true;
    }
    if (best) {
      raceBoardsChanged(); // every copy's board reads it again
      this.refreshBoard(now, true);
      changed = true;
    }
    a.client.send("race", this.msg(run, "done", { ms, best, ranked }));
    const clock = (ms / 1000).toFixed(2);
    a.client.send("toast", { text: `${this.course.name}: ${clock} s${best ? " · your best!" : ""}`, kind: best ? "medal" : "info" });
    if (changed) this.room.broadcast("raceBoard", this.boardMsg());
    emitGameEvent(this.room, { type: "raceFinished", playerId: a.id, course: this.course.id, ms, best });
  }

  private fail(a: PlayerActor, run: Run, reason: "time" | "died" | "left" | "moved") {
    this.runs.delete(a.id);
    if (reason !== "left") a.client.send("race", this.msg(run, "failed", { reason }));
  }

  onPlayerJoin(sessionId: string) {
    this.refreshBoard(Date.now());
    this.room.actors.get(sessionId)?.client.send("raceBoard", this.boardMsg());
  }

  onPlayerDrop(a: PlayerActor) {
    const run = this.runs.get(a.id);
    if (run) this.fail(a, run, "left");
    this.lastPos.delete(a.id);
    this.placed.delete(a.id);
  }

  /** Back after a dropped socket: the drop ended any run, so the client hears `idle` and the board. */
  onPlayerReconnect(a: PlayerActor) {
    this.syncTo(a);
  }

  onPlayerLeave(sessionId: string) {
    this.runs.delete(sessionId);
    this.lastPos.delete(sessionId);
    this.placed.delete(sessionId);
  }
}

const byRoom = new WeakMap<BodyRoom, RaceSystem>();
export function racesOf(room: BodyRoom): RaceSystem | undefined {
  return byRoom.get(room);
}

/** SYSTEM_FACTORIES entry: bodies with a course in RACE_COURSES. */
export function createRaceSystem(room: BodyRoom): RoomSystem | null {
  const course = raceCourseOn(room.bodyDef.id);
  if (!course || !room.terrain || !BODIES[course.body]) return null;
  const sys = new RaceSystem(room, course);
  byRoom.set(room, sys);
  return sys;
}
