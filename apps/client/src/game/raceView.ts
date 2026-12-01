// Open races on the client (pure; lane worlds, 2026-11-23): the strip while you run, and the board's
// lines. game/RaceClient.ts draws the rings, the start post, the board panel and the map star.

import { raceClock } from "@firstlight/shared/content/races";
import type { RaceBoardMsg, RaceMsg } from "@firstlight/shared/net/protocol";

/** The strip under the compass: ring k of N and the running clock, or the result for a few seconds. */
export function raceStrip(m: RaceMsg, serverNow: number): { title: string; progress: string; clock: string; tone: "running" | "done" | "failed" } {
  if (m.state === "done") {
    return { title: "Race finished", progress: m.best ? "Your best time!" : m.ranked === false ? "Timed (not ranked)" : "Not your best", clock: raceClock(m.ms ?? 0), tone: "done" };
  }
  if (m.state === "failed") {
    const why = m.reason === "time" ? "out of time" : m.reason === "died" ? "you fell" : m.reason === "moved" ? "you were moved off the course" : "run ended";
    return { title: "Race over", progress: `${why}: pass the start ring to try again`, clock: "", tone: "failed" };
  }
  return { title: "Race", progress: `Ring ${Math.min(m.of, m.next + 1)} of ${m.of}`, clock: raceClock(serverNow - m.startedAt), tone: "running" };
}

/** The board's lines: rank, name and time; the session's best under them. */
export function boardLines(b: RaceBoardMsg, limit = 5): { rows: string[]; session: string[] } {
  const rows = b.rows.slice(0, limit).map((r, i) => `${i + 1}. ${r.name} ${raceClock(r.ms)}`);
  const session = b.session.slice(0, 3).map((r) => `${r.name}${r.agent ? " [AI]" : ""} ${raceClock(r.ms)}`);
  return { rows: rows.length ? rows : ["No times yet: be the first"], session };
}
