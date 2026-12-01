// Runtime records for everything that can be hit: players (with their character data) and NPCs.

import type { Client } from "@colyseus/core";
import type { CharacterData } from "@firstlight/shared/content/character";
import type { InvItem } from "@firstlight/shared/net/protocol";
import type { NpcState, PlayerState } from "@firstlight/shared/net/schema";
import type { Identity } from "../auth/identity.ts";
import type { Sandbox } from "../sandbox.ts";
import type { V3 } from "./geometry.ts";

export interface PosSample {
  t: number;
  x: number;
  y: number;
  z: number;
}

export interface PlayerActor {
  kind: "player";
  id: string; // sessionId
  client: Client;
  identity: Identity;
  char: CharacterData;
  state: PlayerState;
  history: PosSample[];
  lastX: number;
  lastY: number;
  lastZ: number;
  lastMoveAt: number;
  /** Last input message received, accepted or refused (idle bodies get server gravity). */
  lastInputAt?: number;
  joinedAt: number;
  violations: number;
  lastAttackAt: number;
  reloadEndsAt: number;
  heat: number;
  overheatUntil: number;
  blocking: boolean;
  combatUntil: number;
  /** Regeneration held until then (a boss fight or a defend attempt, REGEN.PAUSED_IN; combat.ts holdRegen). */
  noRegenUntil?: number;
  /** Last Breath (build tree, #81): when it can save this player again (ms epoch; absent = ready). */
  lastBreathReadyAt?: number;
  /** Dodge rolls used, newest last (ms epoch): with Second Roll (tree) two can be out at once. */
  dodgeTimes?: number[];
  protectedUntil: number;
  /** Heals over time; `left` (HP still to come) makes the total exact regardless of tick timing. */
  heals: { perSec: number; until: number; left?: number }[];
  burn: { perSec: number; until: number; by: string } | null;
  healCooldownUntil: number;
  tonicCooldownUntil: number;
  logoutEndsAt: number | null;
  dead: boolean;
  diedAt: number;
  lastDamagedBy: string | null;
  youDirty: boolean;
  /** Minor private-state change (magazine count): send `you` soon, at most every YOU_LAZY_MS. */
  youLazy?: boolean;
  lastYouAt?: number;
  /** Retired by a newer session or an account merge: never save, never act. */
  superseded?: boolean;
  /** Leave hooks have run (BodyRoom.detach): no longer a connected player. */
  detached?: boolean;
  /** Body-removed hooks have run (BodyRoom.removeBody): gone from the room's world. */
  removed?: boolean;
  /** Logout countdown start position (cancel if moved > 0.5 m from it). */
  logoutFrom?: [number, number, number];
  loggedOut?: boolean;
  /** Movement budget (metres) refilled over time; dodge allowance once per cooldown (movement.ts). */
  moveBudget: number;
  lastBudgetAt: number;
  lastDodgeAt: number;
  /** Metres the next dodge may add, refilled by budget the full bank couldn't hold (movement.ts). */
  dodgeReserve: number;
  /** One-off distance (dodge, knockback) usable until `moveBonusUntil`. */
  moveBonus: number;
  moveBonusUntil: number;
  /** Highest radius since last grounded (server-side fall damage). */
  peakRadius: number;
  airborne: boolean;
  swimming: boolean;
  /** Ballistic envelope while airborne: last grounded time and radius, and the launch speed allowed. */
  airStartAt: number;
  airStartLen: number;
  airLiftV: number;
  /** The pull the envelope falls under (m/s²): the body's (Lumen's is low, #6). */
  airG: number;
  /** The last hurt the world dealt (no attacker): its cause names a death that follows it (lava, D-planet-1). */
  worldHurt?: { cause: string; at: number };
  /** Server-side charge tracking (bow draw, heavy melee, hand seals). */
  chargeStartedAt: number;
  /** The held item (by identity) the current charge was started with; equipping or moving items
   *  ends the charge, and a seal released with anything else is refused. */
  chargeItem: InvItem | null;
  specialReadyAt: number;
  lastPhraseAt: number;
  healAcc: number;
  /** Riding a horse (horses/HorseSystem). Movement allows horse speed, no dodge, no attacks. */
  mounted?: boolean;
  /** Mounted movement budget lasts until here after a dismount (the client learns a round trip later). */
  mountGraceUntil?: number;
  /** When `mounted` last changed (combat rewinds the rider's lifted hit capsule with the position). */
  mountChangedAt?: number;
  /** NPC status effects enforced by movement validation (see npc/effects.ts). */
  npcFx?: NpcMoveFx;
  /** In an admin sandbox (sandbox.ts, D-admin-3): a copy of the character in a private room; never saved. */
  sandbox?: Sandbox;
  /** This join made the character (no saved one): the funnel's new-character cohort (world/funnel.ts). */
  charCreated?: boolean;
  /** Moving into a sandbox (adminMode.ts): leaving out of a fight before then is a handoff, not a linger. */
  toSandboxUntil?: number;
  /**
   * The server moved this body itself (spells: Skipstep) from this place, and the client may not
   * have heard yet: until `until`, inputs still sent from nearer the old place than the new one are
   * dropped instead of being corrected (staleAfterServerMove).
   */
  serverMove?: { x: number; y: number; z: number; until: number };
  /**
   * How many times the server put this body somewhere without moving it there (BodyRoom.relocate: an
   * admin teleport, fast travel, a quest's or an egg's teleport). Systems that judge a path (races.ts)
   * drop the segment across a change. A Skipstep is movement along a checked path, not a relocation.
   */
  relocations?: number;
}

/**
 * Is this input one the client sent before it heard of a server move (PlayerActor.serverMove)? Such
 * inputs are dropped: correcting each would snap the client back and forth for a round trip. The
 * first input from the new place ends the hold.
 */
export function staleAfterServerMove(a: PlayerActor, m: { x: number; y: number; z: number }, now: number): boolean {
  const s = a.serverMove;
  if (!s) return false;
  if (now < s.until && Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z) < Math.hypot(m.x - a.lastX, m.y - a.lastY, m.z - a.lastZ)) return true;
  a.serverMove = undefined;
  return false;
}

/**
 * Is this admin-mode switch on for `a`? Only in a sandbox (the switches live there) and only while
 * the identity is an admin: never in the real world, whatever an actor holds.
 */
export function adminSwitch(a: PlayerActor, k: "fly" | "god" | "speed"): boolean {
  return !!a.identity?.admin && !!a.sandbox && !a.sandbox.closed && a.sandbox.switches[k];
}

/** Why a hit on an NPC dealt nothing (ServerMessages `immune`); unset = an unspecified cause. */
export type ImmuneReason = "spawning" | "evading" | "invulnerable" | "shield" | "arena";
export interface ImmuneWhy {
  reason: ImmuneReason | null;
}

/** Movement effects from NPC attacks: chill/slow, Cease-and-Desist (no sprint, no dodge), Undertow pull. */
export interface NpcMoveFx {
  slow: number;
  slowUntil: number;
  noSprintUntil: number;
  pull: { c: V3; speed: number; until: number } | null;
}

export interface NpcActor {
  kind: "npc";
  id: string;
  /** Content id ("hopbit", "woolback", "tidewrath"…): death and damage events report it. */
  defId?: string;
  state: NpcState;
  history: PosSample[];
  radius: number;
  height: number;
  /** Called by combat when damaged; AI may react (aggro). */
  onDamaged?: (amount: number, by: string) => void;
  onKilled?: (by: string | null) => void;
  /** Extra damage multiplier (armour), 1 = none. */
  armour?: number;
  /**
   * Optional mitigation (replaces `armour`): shields, boss weak windows, invulnerable states.
   * Gets the damage after the weak-point multiplier (and who dealt it) and returns what to apply;
   * ≤ 0 = no damage, with the cause in `why` when it knows one (the attacker is told; combat.ts).
   */
  mitigate?: (amount: number, weak: boolean, fromDir?: V3, attacker?: PlayerActor | NpcActor | null, why?: ImmuneWhy) => number;
  /**
   * Weak-point test for a ray that hit this NPC's capsule at distance `t` (bosses: does the ray pass
   * through an exposed weak-point volume?). Replaces the generic "top of the capsule" test.
   */
  weakPoint?: (o: V3, d: V3, t: number) => boolean;
  /** Multiplier for weak-point hits on this NPC; replaces the weapon's headshot multiplier when set. */
  weakMult?: number;
  boss?: boolean;
  /** A movement slow (spells: Frostbloom): walking speed × (1 − amount) until `until`. The NPC brain reads it. */
  slow?: { amount: number; until: number };
}

/** An NPC's walking-speed factor right now (1 = normal). */
export function npcSpeedFactor(n: NpcActor, now: number): number {
  const s = n.slow;
  return s && now < s.until ? 1 - s.amount : 1;
}

export type Actor = PlayerActor | NpcActor;

export function actorPos(a: Actor): V3 {
  return [a.state.x, a.state.y, a.state.z];
}

export function pushHistory(a: Actor, now: number) {
  a.history.push({ t: now, x: a.state.x, y: a.state.y, z: a.state.z });
  if (a.history.length > 12) a.history.shift();
}

/** Position `ms` milliseconds ago (lag compensation), interpolated from the tick history. */
export function positionAgo(a: Actor, now: number, ms: number): V3 {
  const t = now - ms;
  const h = a.history;
  if (h.length === 0 || t >= h[h.length - 1]!.t) return actorPos(a);
  for (let i = h.length - 1; i > 0; i--) {
    const b = h[i]!, p = h[i - 1]!;
    if (t >= p.t) {
      const k = (t - p.t) / Math.max(1, b.t - p.t);
      return [p.x + (b.x - p.x) * k, p.y + (b.y - p.y) * k, p.z + (b.z - p.z) * k];
    }
  }
  const f = h[0]!;
  return [f.x, f.y, f.z];
}

/** Horses: riding, or just off the horse while the server still budgets horse speed for the
 *  client's in-flight inputs (HORSE.dismountGraceMs). No weapons, guard, draw or scope meanwhile. */
export function inSaddle(a: PlayerActor, now: number): boolean {
  return !!a.mounted || now < (a.mountGraceUntil ?? 0);
}

/** Was the player riding at time `t`? Changes are at least HORSE.toggleCooldownMs apart, longer than
 *  any rewind, so only the last one matters. */
export function mountedAt(a: PlayerActor, t: number): boolean {
  return t >= (a.mountChangedAt ?? 0) ? !!a.mounted : !a.mounted;
}
