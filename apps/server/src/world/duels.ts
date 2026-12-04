// The duel ring in Portus (lane worlds, 2026-11-23; content/duels.ts). Server-decided, opt-in:
//   idle → offer:     exactly two players stand in the ring (alive, connected). Both hear the offer.
//   offer → countdown: both sent `duel {action: "accept"}` while still inside. Both are healed.
//   countdown → fight: the safe zone lifts for the two of them only (BodyRoom.unsafeFor), and only
//                     while they stay in the ring; combat lets them hurt each other and nobody else
//                     (CombatHost.duels.allows).
//   fight → over:     a knock-out (the blow that would kill leaves 1 HP: CombatHost.duels.knockOut),
//                     one walking out of the ring or leaving the world (the other wins), or maxS
//                     (a draw). Both are healed and safe again at once; nobody drops anything.
// The ring's board counts wins for the session (this room). Everyone on the body hears the ring's
// state (`duel`), so spectators see who is fighting; the hits themselves are the normal ones.

import { z } from "zod";
import { DUEL_RING, DUEL_RULES } from "@firstlight/shared/content/duels";
import type { DuelMsg } from "@firstlight/shared/net/protocol";
import { PF } from "@firstlight/shared/net/schema";
import { townDir } from "@firstlight/shared/planet/townFrame";
import { actorPos, type Actor, type PlayerActor } from "./actors.ts";
import { MESSAGE_RATES, type BodyRoom } from "./BodyRoom.ts";
import { emitGameEvent } from "./events.ts";
import type { V3 } from "./geometry.ts";
import type { RoomSystem } from "./systems.ts";

const duelSchema = z.object({ action: z.enum(["accept", "decline"]), offer: z.number().int().nonnegative() });

export const DUEL_TIME = {
  /** Scales the offer, countdown and fight clocks (tests shrink it). */
  timeScale: 1,
};
/** The session's wins are kept for at most this many accounts. */
const DUEL_WINS_KEPT = 200;
const ms = (s: number) => Math.max(1, Math.round(s * 1000 * DUEL_TIME.timeScale));

type Phase = "offer" | "countdown" | "fight";

interface Duel {
  /** The offer's id: an answer names it, so a late or stray key can't accept the next pair's offer. */
  id: number;
  phase: Phase;
  a: PlayerActor;
  b: PlayerActor;
  accepted: Set<string>;
  /** offer: expires; countdown: the fight starts; fight: the draw. */
  at: number;
}

export class DuelSystem implements RoomSystem {
  readonly room: BodyRoom;
  /** The ring's centre on the ground. */
  readonly centre: V3;
  duel: Duel | null = null;
  /** userId → { name, wins } this session. */
  readonly wins = new Map<string, { name: string; wins: number }>();
  /** Who declined the standing pair's offer: no new offer to the same two until one steps out. */
  private declined: string | null = null;
  private acc = 0;
  private offers = 0;
  private readonly lift = (a: PlayerActor) => this.fighting(a) && this.inRing(a, DUEL_RULES.leaveSlack);

  constructor(room: BodyRoom) {
    this.room = room;
    MESSAGE_RATES.duel ??= 5; // here, not at load: BodyRoom.ts and this module import each other
    const R = room.bodyDef.radius;
    this.centre = room.snapToGround(townDir(DUEL_RING.east, DUEL_RING.north, R).map((v) => v * R));
    room.unsafeFor.add(this.lift);
    room.host.duels = {
      allows: (a, b) => this.allows(a, b),
      knockOut: (t, by) => this.knockOut(t, by),
      supports: (a, b) => this.supports(a, b),
    };
    room.onMessage("duel", duelSchema, (c, m) => this.answer(c.sessionId, m.action, m.offer));
    // Late handlers (the browser registers its own after the join) ask again.
    room.onMessage("duelSync", z.object({}).passthrough().optional(), (c) => this.onPlayerJoin(c.sessionId));
  }

  /** In a duel's fight (not its offer or countdown). */
  fighting(a: Actor | null): boolean {
    const d = this.duel;
    return !!a && !!d && d.phase === "fight" && (d.a === a || d.b === a);
  }

  private inRing(a: PlayerActor, slack = 0): boolean {
    const p = actorPos(a);
    return Math.hypot(p[0] - this.centre[0], p[1] - this.centre[1], p[2] - this.centre[2]) <= DUEL_RING.radius + slack;
  }

  /** In a duel once both accepted: its countdown or its fight. */
  engaged(a: Actor | null): boolean {
    const d = this.duel;
    return !!a && !!d && (d.phase === "countdown" || d.phase === "fight") && (d.a === a || d.b === a);
  }

  /**
   * May `a` patch up `b` (a targeted Patchkit, asked when the channel starts and when it lands)? The
   * same boundary as the blows, from the countdown on: nobody outside heals a duellist and a
   * duellist heals nobody outside. Yourself always.
   */
  supports(a: Actor, b: Actor): boolean {
    if (a === b) return true;
    return this.engaged(a) === this.engaged(b);
  }

  /** Fighters hurt each other only; nobody else touches a fighter, and a fighter touches nobody else. */
  allows(a: Actor | null, b: Actor): boolean {
    const fa = this.fighting(a), fb = this.fighting(b);
    if (!fa && !fb) return true;
    return fa && fb && a !== b;
  }

  knockOut(target: PlayerActor, _by: Actor | null): boolean {
    const d = this.duel;
    if (!d || !this.fighting(target)) return false;
    this.end(target === d.a ? d.b : d.a, target, "ko");
    return true;
  }

  /**
   * An answer to the offer `offer`. It counts only for the offer it names, while that offer stands
   * (before its deadline), from one of its two, and while both still stand in the ring (the tick
   * would end the offer on its next pass anyway; an answer between passes must not slip through).
   */
  private answer(sessionId: string, action: "accept" | "decline", offer: number) {
    const d = this.duel;
    const a = this.room.actors.get(sessionId);
    if (!a) return;
    const deny = (reason: string) => a.client.send("denied", { action: "duel", reason });
    if (!d || d.phase !== "offer" || (d.a !== a && d.b !== a)) return deny("no offer");
    if (d.id !== offer) return deny("old offer");
    if (Date.now() >= d.at) return deny("expired");
    if (!this.present(d.a) || !this.present(d.b) || !this.inRing(d.a) || !this.inRing(d.b)) return deny("not in the ring");
    if (action === "decline") {
      this.declined = this.pairKey(d.a, d.b);
      this.duel = null;
      this.send({ state: "over", offer: d.id, ...this.who(d), winner: null, reason: "declined" });
      return;
    }
    d.accepted.add(a.id);
    if (d.accepted.size < 2) return this.send(this.msg());
    d.phase = "countdown";
    d.at = Date.now() + ms(DUEL_RULES.countdownS);
    for (const p of [d.a, d.b]) this.heal(p);
    this.send(this.msg());
  }

  private pairKey(a: PlayerActor, b: PlayerActor) {
    return [a.id, b.id].sort().join("|");
  }

  private present(a: PlayerActor): boolean {
    return this.room.actors.get(a.id) === a && !a.dead && !(a.state.flags & PF.LINGER);
  }

  tick(dtMs: number, now: number) {
    this.acc += dtMs;
    if (this.acc < 100) return;
    this.acc = 0;
    const d = this.duel;
    if (!d) {
      const inside = [...this.room.actors.values()].filter((a) => this.present(a) && this.inRing(a));
      if (inside.length !== 2) {
        if (inside.length < 2) this.declined = null;
        return;
      }
      const [a, b] = inside as [PlayerActor, PlayerActor];
      if (this.declined === this.pairKey(a, b)) return;
      this.duel = { id: ++this.offers, phase: "offer", a, b, accepted: new Set(), at: now + ms(DUEL_RULES.offerS) };
      this.send(this.msg());
      for (const p of [a, b]) p.client.send("toast", { text: `Duel? ${(p === a ? b : a).state.name} is in the ring with you: accept to fight`, kind: "info" });
      return;
    }
    // Someone gone: the one still here wins a fight; an offer or countdown just ends.
    for (const [p, other] of [[d.a, d.b], [d.b, d.a]] as const) {
      if (this.present(p) && this.inRing(p, DUEL_RULES.leaveSlack)) continue;
      if (d.phase === "fight") this.end(this.present(other) ? other : null, p, "left");
      else {
        this.duel = null;
        this.send({ state: "idle" });
      }
      return;
    }
    if (d.phase === "offer" && now >= d.at) {
      this.declined = this.pairKey(d.a, d.b);
      this.duel = null;
      this.send({ state: "over", offer: d.id, ...this.who(d), winner: null, reason: "declined" });
    } else if (d.phase === "countdown" && now >= d.at) {
      d.phase = "fight";
      d.at = now + ms(DUEL_RULES.maxS);
      for (const p of [d.a, d.b]) {
        p.protectedUntil = 0; // their own consent: the login shield doesn't stop the duel
        p.client.send("toast", { text: "Fight!", kind: "warn" });
      }
      this.send(this.msg());
    } else if (d.phase === "fight" && now >= d.at) this.end(null, null, "time");
  }

  private end(winner: PlayerActor | null, loser: PlayerActor | null, reason: "ko" | "time" | "left") {
    const d = this.duel;
    if (!d) return;
    this.duel = null;
    this.declined = this.pairKey(d.a, d.b); // step out and back in for a rematch
    // Both healed and out of combat, a fighter whose socket dropped (lingering) too: the duel's
    // combat tag must not keep a body in the world or let it be caught.
    for (const p of [d.a, d.b]) if (!p.dead) this.heal(p);
    // Our test accounts and load bots fight but never count on the board.
    if (winner && !winner.identity.test && !winner.identity.loadtest) {
      const id = winner.identity.userId;
      const w = this.wins.get(id) ?? { name: winner.state.name, wins: 0 };
      w.wins++;
      w.name = winner.state.name;
      this.wins.set(id, w);
      if (this.wins.size > DUEL_WINS_KEPT) {
        // Bounded: the fewest wins go first (the board shows the top few).
        const least = [...this.wins].sort((x, y) => x[1].wins - y[1].wins)[0]!;
        this.wins.delete(least[0]);
      }
      this.room.broadcast("duelBoard", this.board());
    }
    this.send({ state: "over", offer: d.id, ...this.who(d), winner: winner?.id ?? null, reason });
    const text = winner ? `${winner.state.name} won the duel against ${(winner === d.a ? d.b : d.a).state.name}` : "The duel ended in a draw";
    for (const p of [d.a, d.b]) if (this.present(p)) p.client.send("toast", { text, kind: winner === p ? "medal" : "info" });
    emitGameEvent(this.room, { type: "duelEnded", winnerId: winner?.id ?? null, loserId: loser?.id ?? null, reason });
  }

  /** Full HP, no burn left ticking, out of combat (safe again at once), no lingering logout. */
  private heal(p: PlayerActor) {
    p.state.hp = p.state.maxHp;
    p.burn = null;
    p.combatUntil = 0;
  }

  board() {
    return { rows: [...this.wins.values()].sort((a, b) => b.wins - a.wins).slice(0, DUEL_RULES.boardRows).map((w) => ({ name: w.name, wins: w.wins })) };
  }

  private who(d: Duel) {
    return { a: { id: d.a.id, name: d.a.state.name }, b: { id: d.b.id, name: d.b.state.name } };
  }

  msg(): DuelMsg {
    const d = this.duel;
    if (!d) return { state: "idle" };
    return { state: d.phase, offer: d.id, ...this.who(d), accepted: [...d.accepted], at: d.at };
  }

  private send(m: DuelMsg) {
    this.room.broadcast("duel", m);
  }

  /** The ring's state (`idle` when free) and its board: on join, on `duelSync` and on reconnect. */
  onPlayerJoin(sessionId: string) {
    const a = this.room.actors.get(sessionId);
    a?.client.send("duel", this.msg());
    a?.client.send("duelBoard", this.board());
  }

  onPlayerReconnect(a: PlayerActor) {
    this.onPlayerJoin(a.id);
  }

  dispose() {
    this.room.unsafeFor.delete(this.lift);
    if (this.room.host) this.room.host.duels = undefined;
  }
}

const byRoom = new WeakMap<BodyRoom, DuelSystem>();
export function duelsOf(room: BodyRoom): DuelSystem | undefined {
  return byRoom.get(room);
}

/** SYSTEM_FACTORIES entry: Portus only. */
export function createDuelSystem(room: BodyRoom): RoomSystem | null {
  if (room.bodyDef.id !== "portus") return null;
  const sys = new DuelSystem(room);
  byRoom.set(room, sys);
  return sys;
}
