// The duel ring in Portus (duels.ts, content/duels.ts): SDK bots against the real server. Opt-in,
// server-decided, nobody else can be hurt, nobody dies or drops anything, wins counted on the board.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BODIES } from "@firstlight/shared";
import { DUEL_RING } from "@firstlight/shared/content/duels";
import { townDir } from "@firstlight/shared/planet/townFrame";
import { dealDamage } from "../src/world/combat.ts";
import { DUEL_TIME, duelsOf } from "../src/world/duels.ts";
import { safeLeave, startServer } from "./helpers.ts";
import { bot, harness, serverRoom, sleep, tpAndWait, until, type Bot } from "./quest-helpers.ts";

const SCALE = DUEL_TIME.timeScale;
beforeEach(async () => {
  harness.game = await startServer();
});
afterEach(async () => {
  DUEL_TIME.timeScale = SCALE;
  for (const r of harness.rooms.splice(0)) await safeLeave(r);
  await harness.game!.close();
});

const R = BODIES.portus.radius;
/** A town point `east`/`north` metres off the ring's centre, on the ground the server uses. */
function spot(b: Bot, east: number, north = 0): [number, number, number] {
  const d = townDir(DUEL_RING.east + east, DUEL_RING.north + north, R);
  return serverRoom(b).snapToGround([d[0] * R, d[1] * R, d[2] * R]);
}
const duels = (b: Bot) => (b.msgs.get("duel") ?? []) as any[];
const lastDuel = (b: Bot) => duels(b).at(-1);
const actor = (b: Bot) => serverRoom(b).actors.get(b.id)!;
const hit = (from: Bot, to: Bot, amount: number) => dealDamage(serverRoom(from).host, actor(from), actor(to), amount, false);

async function pair(names: [string, string]): Promise<[Bot, Bot]> {
  const a = await bot(names[0], "portus");
  const b = await bot(names[1], "portus");
  await tpAndWait(a, spot(a, -2));
  await tpAndWait(b, spot(b, 2));
  await until("offer", () => lastDuel(a)?.state === "offer" && lastDuel(b)?.state === "offer");
  return [a, b];
}

async function fight(a: Bot, b: Bot) {
  a.send("duel", { action: "accept" });
  await until("one accepted", () => (lastDuel(b)?.accepted ?? []).length === 1);
  expect(lastDuel(b).state).toBe("offer");
  b.send("duel", { action: "accept" });
  await until("countdown", () => lastDuel(a)?.state === "countdown");
  // Still the safe town during the countdown: no hits.
  expect(hit(a, b, 10)).toBe(false);
  await until("fight", () => lastDuel(a)?.state === "fight", 8000);
}

describe("the duel ring in Portus", () => {
  it("offers a duel to the two in the ring; both accept; they hurt each other only; a knock-out ends it, heals both, drops nothing", async () => {
    DUEL_TIME.timeScale = 0.2;
    const [a, b] = await pair(["duel_a", "duel_b"]);
    const c = await bot("duel_watch", "portus"); // a spectator, nearby in the safe town
    await tpAndWait(c, spot(c, 0, 12));
    expect(duelsOf(serverRoom(a))!.duel!.phase).toBe("offer");
    await fight(a, b);
    expect(hit(a, b, 10)).toBe(true);
    expect(hit(b, a, 10)).toBe(true);
    // Nobody else: the spectator can't hurt a fighter, and a fighter can't hurt the spectator.
    expect(hit(c, a, 10)).toBe(false);
    expect(hit(a, c, 10)).toBe(false);
    expect(lastDuel(c).state).toBe("fight"); // spectators see it
    const bActor = actor(b);
    const deathsBefore = b.count("death") + a.count("death");
    expect(hit(a, b, 99_999)).toBe(true);
    expect(bActor.dead).toBe(false);
    await until("over", () => lastDuel(a)?.state === "over");
    expect(lastDuel(c)).toMatchObject({ state: "over", winner: a.id, reason: "ko" });
    expect(bActor.state.hp).toBe(bActor.state.maxHp);
    expect(actor(a).state.hp).toBe(actor(a).state.maxHp);
    await sleep(200);
    expect(b.count("death") + a.count("death")).toBe(deathsBefore);
    await until("board", () => (c.msgs.get("duelBoard") ?? []).some((m: any) => m.rows[0]?.wins === 1));
    expect((c.msgs.get("duelBoard") as any[]).at(-1).rows).toEqual([{ name: "duel_a", wins: 1 }]);
    // Safe again at once: no more hits.
    expect(hit(a, b, 10)).toBe(false);
  });

  it("only after both accept: a decline or a lapsed offer starts nothing, and nobody is hurt", async () => {
    DUEL_TIME.timeScale = 0.05;
    const [a, b] = await pair(["dec_a", "dec_b"]);
    a.send("duel", { action: "accept" });
    await sleep(150);
    expect(hit(a, b, 10)).toBe(false); // one acceptance is no consent
    b.send("duel", { action: "decline" });
    await until("declined", () => lastDuel(a)?.state === "over" && lastDuel(a).reason === "declined");
    await sleep(300);
    expect(duelsOf(serverRoom(a))!.duel).toBeNull(); // no new offer to the same two while they stand there
    // A stranger asking to accept is refused.
    const c = await bot("dec_c", "portus");
    c.send("duel", { action: "accept" });
    await until("denied", () => (c.msgs.get("denied") ?? []).some((d: any) => d.action === "duel"));
  });

  it("walking out of the ring forfeits; leaving the world forfeits; the clock runs out as a draw", async () => {
    DUEL_TIME.timeScale = 0.05; // fight 4.5 s
    const [a, b] = await pair(["out_a", "out_b"]);
    await fight(a, b);
    await tpAndWait(b, spot(b, 0, 20));
    await until("forfeit", () => lastDuel(a)?.state === "over");
    expect(lastDuel(a)).toMatchObject({ winner: a.id, reason: "left" });
    await tpAndWait(a, spot(a, 0, 25));

    const [c, d] = await pair(["out_c", "out_d"]);
    await fight(c, d);
    await safeLeave(d.room);
    await until("left", () => lastDuel(c)?.state === "over");
    expect(lastDuel(c)).toMatchObject({ winner: c.id, reason: "left" });
    await tpAndWait(c, spot(c, 0, -25));

    const [e, f] = await pair(["out_e", "out_f"]);
    await fight(e, f);
    await until("draw", () => lastDuel(e)?.state === "over", 10_000);
    expect(lastDuel(e)).toMatchObject({ winner: null, reason: "time" });
  }, 60_000);
});
