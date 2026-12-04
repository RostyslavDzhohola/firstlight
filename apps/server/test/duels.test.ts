// The duel ring in Portus (duels.ts, content/duels.ts): SDK bots against the real server. Opt-in,
// server-decided, nobody else can be hurt, nobody dies or drops anything, wins counted on the board.

import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { BODIES } from "@firstlight/shared";
import { DUEL_RING } from "@firstlight/shared/content/duels";
import { townDir } from "@firstlight/shared/planet/townFrame";
import { dealDamage } from "../src/world/combat.ts";
import { DUEL_TIME, duelsOf } from "../src/world/duels.ts";
import { safeLeave, startServer } from "./helpers.ts";
import { bot, dropSocket, harness, serverRoom, sleep, tpAndWait, until, type Bot } from "./quest-helpers.ts";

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

async function pair(names: [string, string], east: [number, number] = [-2, 2]): Promise<[Bot, Bot]> {
  const a = await bot(names[0], "portus");
  const b = await bot(names[1], "portus");
  await tpAndWait(a, spot(a, east[0]));
  await tpAndWait(b, spot(b, east[1]));
  await until("offer", () => lastDuel(a)?.state === "offer" && lastDuel(b)?.state === "offer");
  return [a, b];
}

/** Answer the offer standing now (its id from the last `duel` message). */
const answer = (b: Bot, action: "accept" | "decline") => b.send("duel", { action, offer: lastDuel(b).offer });

async function fight(a: Bot, b: Bot) {
  await accept(a, b);
  // Still the safe town during the countdown: no hits.
  expect(hit(a, b, 10)).toBe(false);
  await until("fight", () => lastDuel(a)?.state === "fight", 8000);
}

/** Both accept: the countdown starts. */
async function accept(a: Bot, b: Bot) {
  answer(a, "accept");
  await until("one accepted", () => (lastDuel(b)?.accepted ?? []).length === 1);
  expect(lastDuel(b).state).toBe("offer");
  answer(b, "accept");
  await until("countdown", () => lastDuel(a)?.state === "countdown");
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
    answer(a, "accept");
    await sleep(150);
    expect(hit(a, b, 10)).toBe(false); // one acceptance is no consent
    answer(b, "decline");
    await until("declined", () => lastDuel(a)?.state === "over" && lastDuel(a).reason === "declined");
    await sleep(300);
    expect(duelsOf(serverRoom(a))!.duel).toBeNull(); // no new offer to the same two while they stand there
    // A stranger asking to accept is refused.
    const c = await bot("dec_c", "portus");
    c.send("duel", { action: "accept", offer: 1 });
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

  it("an answer counts only for the offer it names, before its deadline, with both still in the ring", async () => {
    DUEL_TIME.timeScale = 1;
    const [a, b] = await pair(["ans_a", "ans_b"]);
    const sys = duelsOf(serverRoom(a))!;
    const id = lastDuel(a).offer as number;
    expect(id).toBe(sys.duel!.id);
    const denied = (x: Bot) => ((x.msgs.get("denied") ?? []) as any[]).filter((d) => d.action === "duel").map((d) => d.reason);
    // Another offer's id (an old strip, a stray key): refused, nothing accepted.
    a.send("duel", { action: "accept", offer: id + 1 });
    await until("old offer refused", () => denied(a).includes("old offer"));
    expect(sys.duel!.accepted.size).toBe(0);
    // One of the two has stepped out between the ring's checks: refused before the tick ends the offer.
    const bodyB = actor(b), keep = [bodyB.state.x, bodyB.state.y, bodyB.state.z] as const;
    const out = spot(b, 0, 20);
    [bodyB.state.x, bodyB.state.y, bodyB.state.z] = out;
    (sys as any).answer(a.id, "accept", id);
    [bodyB.state.x, bodyB.state.y, bodyB.state.z] = keep;
    await until("out of the ring refused", () => denied(a).includes("not in the ring"));
    expect(sys.duel!.accepted.size).toBe(0);
    // Past its deadline (the tick hasn't run yet): refused.
    const at = sys.duel!.at;
    sys.duel!.at = Date.now() - 1;
    (sys as any).answer(a.id, "accept", id);
    sys.duel!.at = at;
    await until("expired refused", () => denied(a).includes("expired"));
    expect(sys.duel!.accepted.size).toBe(0);
    // The right id, in time, both inside: counted.
    answer(a, "accept");
    await until("accepted", () => (lastDuel(b)?.accepted ?? []).includes(a.id));
  });

  it("a spectator's Patchkit can't reach a duellist: refused from the countdown on, and a channel begun before it lands on nothing", async () => {
    DUEL_TIME.timeScale = 0.2; // countdown 0.6 s, inside the 1 s channel
    const [a, b] = await pair(["heal_a", "heal_b"], [-2, 5]);
    const c = await bot("heal_c", "portus");
    await tpAndWait(c, spot(c, 8)); // outside the ring, 3 m from b
    c.send("admin", { cmd: "give", args: { id: "patchkit", qty: 2, tier: 1 } });
    await until("kit", () => [...c.you.hotbar, ...c.you.backpack].some((i: any) => i?.id === "patchkit" && i.qty === 2));
    const slot = () => [...c.you.hotbar, ...c.you.backpack].findIndex((i: any) => i?.id === "patchkit");
    const qty = () => [...c.you.hotbar, ...c.you.backpack].find((i: any) => i?.id === "patchkit")?.qty ?? 0;
    // Begun during the offer (no duel yet: allowed to start), the countdown starts under it: it lands on nothing.
    c.send("use", { slot: slot(), targetId: b.id });
    await until("channel", () => c.count("channel") === 1);
    await accept(a, b);
    await until("channel over", () => c.count("channelEnd") === 1, 4000);
    expect((c.msgs.get("channelEnd") as any[]).at(-1)).toMatchObject({ ok: false, reason: "duel" });
    expect(actor(b).heals).toHaveLength(0);
    expect(qty()).toBe(2); // the kit is kept
    // Begun during the countdown or the fight: refused at once.
    c.send("use", { slot: slot(), targetId: b.id });
    await until("refused", () => ((c.msgs.get("denied") ?? []) as any[]).some((d) => d.action === "use" && d.reason === "duel"));
    // The duellists themselves may still patch up each other and themselves; outside, after the duel, all as before.
    expect(duelsOf(serverRoom(a))!.supports(actor(a), actor(b))).toBe(true);
    expect(duelsOf(serverRoom(a))!.supports(actor(c), actor(c))).toBe(true);
    expect(duelsOf(serverRoom(a))!.supports(actor(b), actor(c))).toBe(false);
  });

  it("a late handler asks with duelSync; a reconnect hears the ring as it is now, not the offer it left", async () => {
    DUEL_TIME.timeScale = 1;
    const [a, b] = await pair(["sync_a", "sync_b"]);
    const c = await bot("sync_c", "portus");
    const n0 = duels(c).length;
    c.send("duelSync", {});
    await until("state on request", () => duels(c).length > n0 && (c.msgs.get("duelBoard") ?? []).length >= 2);
    expect(lastDuel(c)).toMatchObject({ state: "offer", offer: lastDuel(a).offer });
    // a's socket drops: the offer ends while it is away; back, it hears idle.
    const back = await dropSocket(a);
    await until("offer over", () => lastDuel(b)?.state === "idle");
    expect(lastDuel(a).state).toBe("offer"); // what it last heard
    await tpAndWait(b, spot(b, 0, 20)); // b walks off: no new offer when a is back
    const a2 = await back();
    await until("state on reconnect", () => lastDuel(a2)?.state === "idle");
  });

  it("a knock-out never spends Last Breath; the end heals both and clears a burn; a fighter who drops ends it and is healed lingering", async () => {
    DUEL_TIME.timeScale = 0.2;
    const [a, b] = await pair(["edge_a", "edge_b"]);
    actor(b).char.tree = ["body_last_breath"];
    actor(b).lastBreathReadyAt = 0;
    await fight(a, b);
    actor(b).burn = { perSec: 5, until: Date.now() + 60_000, by: a.id };
    expect(hit(a, b, 99_999)).toBe(true);
    await until("over", () => lastDuel(a)?.state === "over");
    expect(lastDuel(a)).toMatchObject({ winner: a.id, reason: "ko" });
    expect(actor(b).lastBreathReadyAt ?? 0).toBe(0); // the duel took the blow, not the real cooldown
    expect(actor(b).burn).toBeNull();
    expect(actor(b).state.hp).toBe(actor(b).state.maxHp);
    // Rematch: step out and back in.
    await tpAndWait(a, spot(a, 0, 20));
    await until("the ring saw a leave", () => (duelsOf(serverRoom(a)) as any).declined === null);
    await tpAndWait(a, spot(a, -2));
    await until("offer again", () => lastDuel(a)?.state === "offer" && lastDuel(b)?.state === "offer");
    await fight(a, b);
    hit(a, b, 10);
    expect(actor(b).combatUntil).toBeGreaterThan(Date.now());
    const bodyB = actor(b);
    const toastsB = b.toasts.length;
    await dropSocket(b);
    await until("forfeit", () => lastDuel(a)?.state === "over");
    expect(lastDuel(a)).toMatchObject({ winner: a.id, reason: "left" });
    expect(bodyB.combatUntil).toBe(0); // healed and out of combat while it lingers
    expect(bodyB.state.hp).toBe(bodyB.state.maxHp);
    expect(b.toasts.length).toBe(toastsB);
  }, 40_000);

  it("test accounts fight but never count on the board", async () => {
    DUEL_TIME.timeScale = 0.2;
    const [a, b] = await pair(["tst_a", "tst_b"]);
    actor(a).identity.test = true;
    await fight(a, b);
    hit(a, b, 99_999);
    await until("over", () => lastDuel(a)?.state === "over");
    expect(duelsOf(serverRoom(a))!.wins.size).toBe(0);
  });
});
