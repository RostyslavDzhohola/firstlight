import { describe, expect, it } from "vitest";
import type { WorldEventMsg } from "@firstlight/shared/net/protocol";
import { feedLine, paidMoment, startMoment, statusLine, WorldEventBook } from "./worldEvents.ts";

const msg = (o: Partial<WorldEventMsg> = {}): WorldEventMsg => ({
  id: "e1", kind: "surge", name: "Glitch Surge", blurb: "waves", state: "waiting", pos: [0, 0, 600], radius: 16, level: 5, near: "Bellwether Watch",
  endsAt: 100_000, progress: 0, goal: 4, ...o,
});

describe("world events on the client", () => {
  it("the book says when one starts, ends, and pays us, keeping our share over the room-wide done", () => {
    const b = new WorldEventBook();
    expect(b.apply(msg(), 0)).toEqual({ started: true, ended: false, paid: false });
    expect(b.apply(msg({ state: "live", inside: 2 }), 1)).toEqual({ started: false, ended: false, paid: false });
    expect(b.active()).toHaveLength(1);
    expect(b.apply(msg({ state: "done", xp: 300, coins: 35 }), 2)).toEqual({ started: false, ended: true, paid: true });
    expect(b.apply(msg({ state: "done" }), 3)).toEqual({ started: false, ended: false, paid: false });
    expect(b.events.get("e1")!.msg.xp).toBe(300);
    expect(b.active()).toHaveLength(0);
    b.prune(20_000);
    expect(b.events.size).toBe(0);
    // Joining while one is over already: no banner.
    expect(b.apply(msg({ id: "e2", state: "gone" }), 0).started).toBe(false);
  });

  it("the server's snapshot replaces the set (join, reconnect): what it no longer has goes; new ones start; a paid share stays", () => {
    const b = new WorldEventBook();
    b.apply(msg({ id: "e1", state: "live" }), 0);
    b.apply(msg({ id: "e2", state: "done", xp: 300, coins: 35 }), 0);
    b.apply(msg({ id: "e9", state: "live" }), 0); // ended while we were away
    const ch = b.replace([msg({ id: "e1", state: "live" }), msg({ id: "e2", state: "done" }), msg({ id: "e3" })], 5);
    expect([...b.events.keys()].sort()).toEqual(["e1", "e2", "e3"]);
    expect(ch.map((c) => [c.msg.id, c.change.started])).toEqual([["e1", false], ["e2", false], ["e3", true]]);
    expect(b.events.get("e2")!.msg.xp).toBe(300);
    b.replace([], 6);
    expect(b.events.size).toBe(0);
  });

  it("words: banner, share, feed and the status strip per kind", () => {
    expect(startMoment(msg())).toMatchObject({ kind: "event", title: "Glitch Surge" });
    expect(startMoment(msg()).reward).toContain("Near Bellwether Watch");
    expect(paidMoment(msg({ state: "done", xp: 300, coins: 35 })).reward).toBe("+300 XP · +35 ◎ · your share");
    expect(feedLine(msg())).toBe("World event: Glitch Surge near Bellwether Watch (level 5)");
    expect(feedLine(msg({ state: "gone" }))).toContain("nobody");
    expect(statusLine(msg(), 40_000, 120)).toBe("Glitch Surge: step into the ring to start it · 120 m · 1:00");
    expect(statusLine(msg({ state: "live", progress: 1, inside: 3 }), 0, 5)).toBe("Glitch Surge: wave 2/4 · 3 in the ring · 5 m");
    expect(statusLine(msg({ kind: "skyfall", name: "Starcrate Fall", state: "falling" }), 95_000, 300)).toBe("Starcrate Fall: landing in 0:05 · 300 m");
    expect(statusLine(msg({ kind: "herd", name: "Woolback Migration", state: "live", progress: 5, goal: 6 }), 0, 40)).toContain("5 of 6 woolbacks");
  });
});
