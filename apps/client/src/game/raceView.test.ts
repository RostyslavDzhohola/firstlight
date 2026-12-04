import { describe, expect, it } from "vitest";
import { boardLines, raceStrip } from "./raceView.ts";

const run = { course: "arcadia_loop", state: "running" as const, next: 3, of: 10, startedAt: 1000, limitMs: 150_000 };

describe("open races on the client", () => {
  it("the strip: ring k of N and the clock while running; the result after", () => {
    expect(raceStrip(run, 63_350)).toEqual({ title: "Race", progress: "Ring 4 of 10", clock: "1:02.35", tone: "running" });
    expect(raceStrip({ ...run, state: "done", ms: 48_120, best: true, ranked: true }, 0)).toMatchObject({ progress: "Your best time!", clock: "0:48.12", tone: "done" });
    expect(raceStrip({ ...run, state: "done", ms: 48_120, best: false, ranked: false }, 0).progress).toBe("Timed (not ranked)");
    expect(raceStrip({ ...run, state: "failed", reason: "time" }, 0).progress).toContain("out of time");
  });

  it("the board: ranked rows, an empty board's invitation, the session with agents marked", () => {
    expect(boardLines({ course: "c", name: "C", rows: [], session: [] })).toEqual({ rows: ["No times yet: be the first"], session: [] });
    const b = boardLines({ course: "c", name: "C", rows: [{ name: "Ada", ms: 51_000 }, { name: "Bo", ms: 52_500 }], session: [{ name: "Scout", ms: 40_000, agent: true }] });
    expect(b.rows).toEqual(["1. Ada 0:51.00", "2. Bo 0:52.50"]);
    expect(b.session).toEqual(["Scout [AI] 0:40.00"]);
  });
});
