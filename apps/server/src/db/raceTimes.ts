// Open races' best times (content/races.ts; migration 15): one row per course and account, kept only
// when it beats the account's own best. The board is the people's: agents, our test accounts and
// banned accounts are left out when it is read (as the home leaderboard does, D-home-6, D-agents-1).

import { stmt, type Db } from "./game-db.ts";
import { IS_TEST } from "./testAccounts.ts";
import { IS_AGENT } from "./agentAccounts.ts";

export interface RaceRow {
  name: string;
  ms: number;
  at: number;
}

/**
 * Bumped whenever what a board shows may have changed outside the room reading it: a new best (in any
 * world copy), a ban or its lifting, a guest's times merged into an account. Each room's board
 * (world/races.ts) reads again when this moves, and anyway once its copy is older than its lifetime.
 */
export const raceBoards = { generation: 0 };

export function raceBoardsChanged(): void {
  raceBoards.generation++;
}

const NOT_BANNED = "NOT EXISTS (SELECT 1 FROM ban b WHERE b.user_id = r.user_id AND (b.until IS NULL OR b.until > ?))";

/** Save a finished run if it is the account's best on the course. True when it was. */
export function recordRaceTime(db: Db, course: string, userId: string, name: string, ms: number, now = Date.now()): boolean {
  const r = stmt(db, `INSERT INTO race_time (course, user_id, name, ms, at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (course, user_id) DO UPDATE SET name = excluded.name, ms = excluded.ms, at = excluded.at WHERE excluded.ms < race_time.ms`).run(course, userId, name, ms, now);
  return r.changes === 1;
}

/** The course's best times, fastest first (ties: first there). */
export function topRaceTimes(db: Db, course: string, limit = 10, now = Date.now()): RaceRow[] {
  return stmt(db, `SELECT r.name, r.ms, r.at FROM race_time r
    WHERE r.course = ? AND ${NOT_BANNED} AND NOT ${IS_TEST("r.user_id")} AND NOT ${IS_AGENT("r.user_id")}
    ORDER BY r.ms ASC, r.at ASC LIMIT ?`).all(course, now, limit) as RaceRow[];
}

/** An account's best on the course (ms), or null. */
export function bestRaceTime(db: Db, course: string, userId: string): number | null {
  const row = stmt(db, "SELECT ms FROM race_time WHERE course = ? AND user_id = ?").get(course, userId) as { ms: number } | undefined;
  return row?.ms ?? null;
}
