// Server-authoritative combat: hitscan with lag compensation, pellets, chain lightning, melee arcs,
// simulated projectiles with splash, damage rules (safe zones, protection, friendly fire on),
// blocking, burn, healing. The room calls these from message handlers and the tick.

import { damageMult, falloff, REGEN, splashFalloff } from "@firstlight/shared/content/progression";
import { BLOCK_CAP, buildStats, playerMaxHp, reloadMs, weaponHeat } from "@firstlight/shared/content/tree";
import { WEAPONS, WEAPON_BY_ID, WEAPON_INDEX, type Destroys, type TierStats, type WeaponDef } from "@firstlight/shared/content/weapons";
import type { Terrain } from "@firstlight/shared";
import { NET } from "@firstlight/shared/net/protocol";
import { PF } from "@firstlight/shared/net/schema";
import { actorPos, adminSwitch, mountedAt, positionAgo, type Actor, type ImmuneWhy, type NpcActor, type PlayerActor } from "./actors.ts";
import { noteKnockback } from "./movement.ts";
import { dist3, HEAD_FROM, inMeleeArc, PLAYER_HEIGHT, PLAYER_RADIUS, rayCapsule, rayTerrain, type V3 } from "./geometry.ts";
import { splashShield, type BubbleHost } from "./support.ts";
import { HORSE } from "@firstlight/shared/content/horse";

/** Lag compensation window: the one shared constant (SPEC §5.3: history ≤ 200 ms). */
export const REWIND_MS = NET.REWIND_MS;
/** No hit taken or dealt for this long: out of combat (logout, pad travel, and regeneration's start, REGEN.DELAY_S). */
export const COMBAT_TAG_MS = REGEN.DELAY_S * 1000;

/**
 * An encounter in REGEN.PAUSED_IN (a boss's fight, a defend attempt) holds `p`'s regeneration while it
 * lasts and for the usual delay after (D-fixplay-2): their own pauses reach the delay, so the combat
 * tag alone would let it start mid-encounter. Called every tick the encounter counts the player in.
 */
export function holdRegen(p: PlayerActor, kind: (typeof REGEN.PAUSED_IN)[number], now: number) {
  if (REGEN.PAUSED_IN.includes(kind)) p.noRegenUntil = now + COMBAT_TAG_MS;
}
export const ORIGIN_SLACK = 7; // metres the shot origin may be from the shooter's head (camera offset)

export interface CombatHost {
  terrain: Terrain;
  now(): number;
  players(): Iterable<PlayerActor>;
  npcs(): Iterable<NpcActor>;
  broadcast(type: string, msg: unknown, except?: PlayerActor): void;
  /** Send only to clients within `radius` metres of `at` (plus the `always` session ids). */
  broadcastNear(type: string, msg: unknown, at: V3, radius: number, always?: string[]): void;
  /** Called after damage is applied; handles deaths. */
  onDamage(target: Actor, amount: number, attacker: PlayerActor | NpcActor | null, weak: boolean): void;
  /** Report where an attack landed (the NPC lane's boss-arena cover listens; npc/boss.ts). */
  onPropHit?(point: V3, power: "light" | "heavy", amount: number): void;
  /** Breakable props (set by destruction.ts): intact ones stop shots and take damage. */
  props?: BreakableHost;
  /**
   * Indestructible structures (planet/sites.ts: the Portus town's walls, houses and towers, a
   * planet's pad outpost and waystones; set by BodyRoom; D-zones-3, D43): they stop shots,
   * projectiles, chain bolts, melee and line of sight, and shelter whoever stands behind them from
   * blasts. Never damaged.
   */
  walls?: WallHost;
  /**
   * Is this player in a safe zone right now, where they stand (set by BodyRoom; D-zones-3)? The
   * tick's SAFE flag can be a tick old after a move, so the attack and damage gates ask this
   * instead. Without it (socket-free tests), the flag.
   */
  safeNow?(a: PlayerActor, now: number): boolean;
  /** Prism Bubbles (set by support.ts): shots, projectiles and splash crossing a shell stop at it. */
  bubbles?: BubbleHost;
  /**
   * Personal wards (set by spells/SpellSystem.ts: the Glasswing Ward): damage a player or creature
   * deals to a warded player is taken from the ward first. Returns the damage that gets through.
   */
  wards?: { absorb(target: PlayerActor, amount: number, attacker: PlayerActor | NpcActor): number };
  /**
   * Duels (set by duels.ts in Portus): `allows` false keeps anyone else's hands off a fighter and a
   * fighter's off anyone else; `knockOut` true turns a blow that would kill a fighter into the duel's
   * end (combat sets 1 HP before asking; the duel then heals both). `supports` false keeps a targeted
   * heal (support.ts) from crossing the same line, from the countdown on.
   */
  duels?: { allows(a: Actor | null, b: Actor): boolean; knockOut(target: PlayerActor, attacker: Actor | null): boolean; supports(a: Actor, b: Actor): boolean };
}

/**
 * Breakable props as seen by combat (implemented by world/destruction.ts). `cls` is the attack's
 * destruction class (the weapon's `destroys`, or "heavy" for heavy attacks); the system decides
 * whether that class can break the prop and applies weapon prop multipliers.
 */
export interface BreakableHost {
  /** First intact prop along a segment (the returned object is reused), or null. Props containing `o` are ignored. */
  raycast(o: V3, d: V3, maxT: number): { index: number; t: number } | null;
  /** Is the point inside intact prop `index`? (Stand-ins without it: never.) */
  contains?(index: number, p: V3): boolean;
  /** Movement footing at the feet: highest intact prop top under them (radius, 0 = none), and whether they're inside a prop. */
  footing?(x: number, y: number, z: number, step: number): { top: number; inside: boolean };
  /** Do feet moving straight from a to b pass through an intact prop (props the start is inside don't count)? */
  crosses?(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean;
  /** `by`: the attacking player's session id (credit for the Demolition Crew medal), or null. */
  damage(index: number, amount: number, cls: Destroys, weaponId: string, dir: V3, by: string | null): void;
  /** `blocked(point)`: a Prism Bubble shell lies between the blast and that prop centre (skip it). */
  splash(at: V3, radius: number, amount: number, cls: Destroys, weaponId: string, by: string | null, exclude?: number, blocked?: (point: V3) => boolean): void;
  arc(pos: V3, facing: V3, range: number, arcDeg: number, amount: number, cls: Destroys, weaponId: string, by: string | null): void;
}

/** Indestructible structures as seen by combat (planet/sites.ts StructureCollider). */
export interface WallHost {
  /** Distance along a ray (unit d) to the first structure within maxT, or Infinity. */
  raycast(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxT: number): number;
}

const playerId = (a: PlayerActor | NpcActor | null): string | null => (a && a.kind === "player" ? a.id : null);

/** propOnRay's index for an indestructible structure (never damaged; nobody stands inside one). */
export const WALL_HIT = -2;

/** Does a structure stand between two points (blasts, melee and NPC strikes don't reach past it)? */
export function wallBetween(host: CombatHost, a: V3, b: V3): boolean {
  if (!host.walls) return false;
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const l = Math.hypot(dx, dy, dz);
  if (l < 1e-6) return false;
  return host.walls.raycast(a[0], a[1], a[2], dx / l, dy / l, dz / l, l) < l;
}

const propHit = { index: -1, t: Infinity };
/**
 * First intact breakable or structure along a ray, ignoring the first `skip` metres (camera rays
 * start behind the shooter's head: props there must not catch the aim). A structure returns the
 * index WALL_HIT. Returns a reused object or null.
 */
function propOnRay(host: CombatHost, o: V3, d: V3, maxT: number, skip = 0): { index: number; t: number } | null {
  if ((!host.props && !host.walls) || !(maxT > skip)) return null;
  const s: V3 = [o[0] + d[0] * skip, o[1] + d[1] * skip, o[2] + d[2] * skip];
  const h = host.props?.raycast(s, d, maxT - skip) ?? null;
  const propT = h ? h.t : Infinity;
  const wallT = host.walls ? host.walls.raycast(s[0], s[1], s[2], d[0], d[1], d[2], Math.min(maxT - skip, propT)) : Infinity;
  if (wallT < propT) {
    propHit.index = WALL_HIT;
    propHit.t = wallT + skip;
    return propHit;
  }
  if (!h) return null;
  propHit.index = h.index;
  propHit.t = h.t + skip;
  return propHit;
}

/** Distance along a camera ray to the shooter's head (where aiming starts to count). */
function behind(o: V3, d: V3, head: V3): number {
  return Math.max(0, (head[0] - o[0]) * d[0] + (head[1] - o[1]) * d[1] + (head[2] - o[2]) * d[2]);
}

/**
 * The point of a camera ray (`d` unit) nearest the shooter's head, never behind the camera. The
 * client sends the camera position as the origin, and a camera zoomed all the way out sits ~9 m
 * behind the head, beyond ORIGIN_SLACK: every ranged shot was refused there, silently (owner report
 * 2026-10-14). The aim line is what counts, so the origin slides along it before the slack check; a
 * line that never comes near the head is still refused.
 */
export function aimOrigin(o: V3, d: V3, head: V3): V3 {
  const t = behind(o, d, head);
  return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
}

export interface Projectile {
  id: number;
  owner: PlayerActor | NpcActor;
  weapon: WeaponDef;
  tier: TierStats;
  damage: number;
  pos: V3;
  vel: V3;
  gravity: number;
  travelled: number;
  maxDist: number;
  pierceLeft: number;
  hit: Set<string>;
  fuseAt: number | null; // grenades
  stuck: boolean;
}

let projectileSeq = 1;

export function selectedWeapon(p: PlayerActor): { def: WeaponDef; tier: TierStats; tierIndex: number; slot: number } {
  const item = p.char.hotbar[p.char.selected];
  const id = item?.id ?? "fists";
  const def = WEAPONS[WEAPON_INDEX.get(id) ?? 0]!;
  const tierIndex = Math.max(0, Math.min(2, (item?.tier ?? 1) - 1));
  return { def, tier: def.tiers[tierIndex]!, tierIndex, slot: p.char.selected };
}

/** Is player `a` in a safe zone right now (the zone where they stand, not the tick-old flag)? */
function safeNow(host: CombatHost | undefined, a: PlayerActor, now: number): boolean {
  return host?.safeNow ? host.safeNow(a, now) : (a.state.flags & PF.SAFE) !== 0;
}

/** Can `a` hurt `b` right now? Safe zones protect both ways; protection after login/respawn. */
export function canHurt(a: Actor | null, b: Actor, now: number, host?: CombatHost): boolean {
  if (host?.duels && !host.duels.allows(a, b)) return false;
  if (b.kind === "player") {
    if (b.dead) return false;
    if (safeNow(host, b, now)) return false;
    if (b.protectedUntil > now) return false;
  } else if (b.state.hp <= 0) return false;
  if (a && a.kind === "player") {
    if (a.dead) return false;
    if (safeNow(host, a, now)) return false;
    if (a.protectedUntil > now) return false;
  }
  return true;
}

/** Feet of an actor's hit capsule `ms` ago: a mounted rider's sit HORSE.riderLift up, in the saddle. */
function capsuleFeet(a: Actor, now: number, ms: number): V3 {
  const f = positionAgo(a, now, ms);
  if (a.kind !== "player" || !mountedAt(a, now - ms)) return f;
  const l = Math.hypot(f[0], f[1], f[2]);
  const k = 1 + HORSE.riderLift / l;
  return [f[0] * k, f[1] * k, f[2] * k];
}

function headPos(p: PlayerActor): V3 {
  const [x, y, z] = actorPos(p);
  const l = Math.hypot(x, y, z);
  return [x + (x / l) * 1.6, y + (y / l) * 1.6, z + (z / l) * 1.6];
}

/** Chest of an actor (splash and line-of-sight tests): 1 m above a player's feet, mid-height for NPCs. */
function chestOf(a: Actor): V3 {
  const [x, y, z] = actorPos(a);
  const l = Math.hypot(x, y, z) || 1;
  const h = a.kind === "player" ? 1.0 : Math.min(a.height * 0.5, 3);
  return [x + (x / l) * h, y + (y / l) * h, z + (z / l) * h];
}

function upOf(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

interface RayTargetHit {
  actor: Actor;
  t: number;
  weak: boolean;
  /** Distance along the ray to the middle of the actor (its point nearest the capsule axis). */
  deep: number;
}

/** Weak-point multiplier: the NPC's own (bosses) or the weapon's headshot multiplier. */
function weakMult(hit: RayTargetHit, tier: TierStats): number {
  if (!hit.weak) return 1;
  if (hit.actor.kind === "npc" && hit.actor.weakMult !== undefined) return hit.actor.weakMult;
  return tier.headMult ?? 1.5;
}

/** How far an actor can be from where it was REWIND_MS ago (a gallop or a knockback, with margin). */
const REWIND_REACH_M = 8;

/** Nearest actor hit by a ray, using rewound positions, ignoring `ignore`. */
function raycastActors(host: CombatHost, o: V3, d: V3, maxT: number, ignore: Set<string>, rewindMs: number): RayTargetHit | null {
  let best: RayTargetHit | null = null;
  const now = host.now();
  // Cheap pre-check before the rewind and the exact capsule test: only actors whose current
  // position lies within the segment's bounding sphere (grown by their size and by how far anyone
  // moves in the rewind window) can be hit. Every shot, aim and projectile step scans all actors.
  const half = Math.min(maxT, 1e4) / 2;
  const mx = o[0] + d[0] * half, my = o[1] + d[1] * half, mz = o[2] + d[2] * half;
  const test = (a: Actor, r: number, h: number) => {
    const reach = half + r + h + REWIND_REACH_M;
    const dx = a.state.x - mx, dy = a.state.y - my, dz = a.state.z - mz;
    if (dx * dx + dy * dy + dz * dz > reach * reach) return;
    if (ignore.has(a.id) || !canHurt(null, a, now, host)) return;
    const hit = rayCapsule(o, d, maxT, capsuleFeet(a, now, rewindMs), r, h);
    if (hit && (!best || hit.t < best.t)) {
      // NPCs with weak-point volumes (bosses) decide for themselves where the weak spot is.
      const weak = a.kind === "player" ? hit.heightAboveFeet >= HEAD_FROM : a.weakPoint ? a.weakPoint(o, d, hit.t) : hit.heightAboveFeet >= h * 0.8;
      best = { actor: a, t: hit.t, weak, deep: hit.deep };
    }
  };
  for (const p of host.players()) if (!p.dead) test(p, PLAYER_RADIUS, PLAYER_HEIGHT);
  for (const n of host.npcs()) if (n.state.hp > 0) test(n, n.radius, n.height);
  return best;
}

export interface FireInput {
  ox: number;
  oy: number;
  oz: number;
  dx: number;
  dy: number;
  dz: number;
  charge?: number;
  /** Release of a held RMB on a weapon with a `special` (the Ember Kunai's Ember Seal). */
  seal?: boolean;
}

export type FireResult = { ok: true } | { ok: false; reason: string };

/** Who may attack at all right now (dead, safe zone as of now, not the last tick's flag; protection,
 *  swimming, the tier's level gate). */
function attackGate(p: PlayerActor, tier: TierStats, now: number, host?: CombatHost): FireResult | null {
  if (p.dead || p.superseded) return { ok: false, reason: "dead" };
  if (safeNow(host, p, now)) return { ok: false, reason: "safe zone" };
  if (p.protectedUntil > now) return { ok: false, reason: "protected" };
  if (p.state.flags & PF.SWIMMING) return { ok: false, reason: "swimming" };
  if (tier.level > p.char.level) return { ok: false, reason: "level gate" };
  return null;
}

/** An attack happened: combat tag, logout cancelled, guard dropped. */
function markAttack(p: PlayerActor, now: number) {
  p.lastAttackAt = now;
  p.combatUntil = now + COMBAT_TAG_MS;
  p.logoutEndsAt = null; // attacking cancels a logout countdown
  if (p.blocking) {
    p.blocking = false; // no blocking while attacking
    p.state.flags &= ~PF.BLOCKING;
  }
}

/** Rate limit, gates, magazine/heat. Mutates actor state when the attack is allowed. */
export function consumeAttack(p: PlayerActor, def: WeaponDef, tier: TierStats, now: number, rateScale = 1, host?: CombatHost): FireResult {
  const gate = attackGate(p, tier, now, host);
  if (gate) return gate;
  if (now - p.lastAttackAt < tier.rate * 1000 * 0.85 * rateScale) return { ok: false, reason: "rate" };
  if (now < p.reloadEndsAt) return { ok: false, reason: "reloading" };
  if (now < p.overheatUntil) return { ok: false, reason: "overheated" };
  const item = p.char.hotbar[p.char.selected];
  const build = buildStats(p.char.tree);
  const reload = reloadMs(def, tier, build); // Quick Hands (tree)
  if (tier.mag !== undefined && item) {
    const mag = item.mag ?? tier.mag;
    if (mag <= 0) {
      p.reloadEndsAt = now + reload;
      item.mag = tier.mag;
      p.youDirty = true;
      return { ok: false, reason: "empty" };
    }
    item.mag = mag - 1;
    if (item.mag <= 0) {
      p.reloadEndsAt = now + reload;
      item.mag = tier.mag;
      p.youDirty = true;
    } else p.youLazy = true; // the ammo readout catches up within ~0.4 s, not one full 'you' per shot
  }
  if (tier.heat !== undefined) {
    // Heat cools at one shot per second of not firing.
    p.heat = Math.max(0, p.heat - (now - p.lastAttackAt) / 1000);
    p.heat += 1;
    if (p.heat >= weaponHeat(tier.heat, build)) {
      p.overheatUntil = now + 1500;
      p.heat = 0;
    }
  }
  markAttack(p, now);
  return { ok: true };
}

export function fire(host: CombatHost, p: PlayerActor, msg: FireInput): FireResult {
  const now = host.now();
  const { def, tier, tierIndex } = selectedWeapon(p);
  if (def.hidden) return { ok: false, reason: "not a weapon" };
  if (def.delivery === "melee" || def.delivery === "none" || def.delivery === "heal" || def.delivery === "bubble") return { ok: false, reason: "not a ranged weapon" };
  const head = headPos(p);
  const dl = Math.hypot(msg.dx, msg.dy, msg.dz);
  if (!(dl > 0.5 && dl < 1.5)) return { ok: false, reason: "dir" };
  const d: V3 = [msg.dx / dl, msg.dy / dl, msg.dz / dl];
  const o = aimOrigin([msg.ox, msg.oy, msg.oz], d, head);
  if (!(dist3(o, head) <= ORIGIN_SLACK)) return { ok: false, reason: "origin" };
  if (msg.seal) return castSpecial(host, p, def, tier, tierIndex, o, d, head, now);
  // Bow draw is timed on the server from the `charge` start message; the client value is ignored.
  let charge = 1;
  if (def.delivery === "arrow") {
    const drawMs = (tier.draw ?? 1) * 1000 * buildStats(p.char.tree).draw; // Quick Hands (tree)
    charge = p.chargeStartedAt > 0 ? Math.max(0, Math.min(1, (now - p.chargeStartedAt) / drawMs)) : 0;
    p.chargeStartedAt = 0;
  }
  const res = consumeAttack(p, def, tier, now, 1, host);
  if (!res.ok) return res;
  // A throw breaks a hand seal in progress (D-balance-7): the seal is a commitment, not free on top of the darts.
  if (def.special) {
    p.chargeStartedAt = 0;
    p.chargeItem = null;
  }
  // Bows, guns and throws take the Bow-and-gun branch's damage (tree); magic weapons take none.
  const build = buildStats(p.char.tree);
  const lvl = damageMult(p.char.level) * (def.cls === "ranged" ? build.rangedDamage : 1);

  switch (def.delivery) {
    case "hitscan":
    case "pellets": {
      // The camera ray only chooses the aim point; damage is traced from the authoritative muzzle,
      // so a camera behind cover can't shoot through it.
      const reach = build.falloffReach; // Far Sight (tree): the falloff and the reach stretch together
      const maxR = (def.falloffTo ?? def.range) * reach;
      const aim = aimPoint(host, p, o, d, maxR, head, 1.5);
      const muzzle = head;
      let base: V3 = [aim[0] - muzzle[0], aim[1] - muzzle[1], aim[2] - muzzle[2]];
      const bl = Math.hypot(base[0], base[1], base[2]) || 1;
      base = [base[0] / bl, base[1] / bl, base[2] / bl];
      const spreadDeg = p.state.flags & PF.SCOPED ? (def.adsSpread ?? 0) : (def.spread ?? 0);
      const rand = Math.random;
      const shots = def.delivery === "pellets" ? (tier.pellets ?? 6) : 1;
      let firstHit: number | null = null;
      let firstDir = base;
      for (let i = 0; i < shots; i++) {
        const dir = jitter(base, spreadDeg, rand);
        const t = hitscan(host, p, muzzle, dir, maxR, tier.damage * lvl, def, tier, reach);
        if (i === 0) {
          firstHit = t;
          firstDir = dir;
        }
      }
      host.broadcastNear("shot", { by: p.id, weapon: WEAPON_INDEX.get(def.id), ox: muzzle[0], oy: muzzle[1], oz: muzzle[2], dx: firstDir[0], dy: firstDir[1], dz: firstDir[2], hit: firstHit === null ? undefined : [muzzle[0] + firstDir[0] * firstHit, muzzle[1] + firstDir[1] * firstHit, muzzle[2] + firstDir[2] * firstHit] }, muzzle, 160);
      return { ok: true };
    }
    case "chain": {
      chain(host, p, o, d, def, tier, lvl);
      return { ok: true };
    }
    case "projectile":
    case "arrow":
    case "thrown": {
      const speed = def.delivery === "arrow" ? 25 + 30 * charge : (def.speed ?? 30);
      const dmg = def.delivery === "arrow" ? ((tier.tap ?? tier.damage) + (tier.damage - (tier.tap ?? tier.damage)) * charge) * lvl : tier.damage * lvl;
      launch(host, p, def, tier, o, d, head, dmg, speed, now);
      if (def.delivery === "thrown") consumeStack(p);
      return { ok: true };
    }
    default:
      return { ok: false, reason: "unsupported" };
  }
}

/** Spawn a projectile from the shooter's hand, aimed at where the camera ray points, and tell the room. */
function launch(host: CombatHost, p: PlayerActor, def: WeaponDef, tier: TierStats, o: V3, d: V3, head: V3, dmg: number, speed: number, now: number) {
  // Specials (the Ember Seal) reach exactly their stated range; other bolts keep the 20% grace.
  const reach = def.hidden ? def.range : def.range * 1.2;
  // Spawn from the shooter's hand, aimed at what the camera ray points at (as far as it flies).
  const aim = aimPoint(host, p, o, d, reach, head, 2);
  const hand: V3 = [head[0], head[1], head[2]];
  let dir: V3 = [aim[0] - hand[0], aim[1] - hand[1], aim[2] - hand[2]];
  const l = Math.hypot(dir[0], dir[1], dir[2]) || 1;
  dir = [dir[0] / l, dir[1] / l, dir[2] / l];
  if (def.delivery === "thrown") {
    const up = upOf(head);
    dir = [dir[0] + up[0] * 0.35, dir[1] + up[1] * 0.35, dir[2] + up[2] * 0.35];
    const l2 = Math.hypot(dir[0], dir[1], dir[2]);
    dir = [dir[0] / l2, dir[1] / l2, dir[2] / l2];
  }
  const pr: Projectile = {
    id: projectileSeq++,
    owner: p,
    weapon: def,
    tier,
    damage: dmg,
    pos: hand,
    vel: [dir[0] * speed, dir[1] * speed, dir[2] * speed],
    gravity: def.gravity ?? 0,
    travelled: 0,
    maxDist: reach,
    pierceLeft: tier.pierce ?? 0,
    hit: new Set([p.id]),
    fuseAt: def.delivery === "thrown" ? now + (tier.fuse ?? def.fuse ?? 1.6) * 1000 : null,
    stuck: false,
  };
  projectiles(host).push(pr);
  host.broadcastNear("projectile", { id: pr.id, by: p.id, weapon: WEAPON_INDEX.get(def.id), x: hand[0], y: hand[1], z: hand[2], vx: pr.vel[0], vy: pr.vel[1], vz: pr.vel[2], g: pr.gravity }, hand, 200);
}

/**
 * A weapon's special (the Ember Kunai's Ember Seal): the server times the hand seal from the `charge`
 * start (at least 90% of the tier's heavyTime), enforces the tier's cooldown, then launches the hidden
 * special def at the same tier: a fireball whose hit bursts with splash and burn (heavy destruction).
 * It spends no kunai and ignores the throw rate and the reload.
 */
function castSpecial(host: CombatHost, p: PlayerActor, def: WeaponDef, tier: TierStats, tierIndex: number, o: V3, d: V3, head: V3, now: number): FireResult {
  const sp = def.special ? WEAPON_BY_ID.get(def.special) : undefined;
  // The seal must have been held with this very item in hand (not fists, not another slot).
  const sameItem = !!p.chargeItem && p.chargeItem === p.char.hotbar[p.char.selected];
  const held = p.chargeStartedAt > 0 && sameItem ? now - p.chargeStartedAt : 0;
  p.chargeStartedAt = 0;
  p.chargeItem = null;
  if (!sp || !tier.cooldown) return { ok: false, reason: "no special" };
  const spTier = sp.tiers[tierIndex]!;
  const gate = attackGate(p, tier, now, host);
  if (gate) return gate;
  if (held < (tier.heavyTime ?? 0.4) * 1000 * 0.9) return { ok: false, reason: "not charged" };
  if (now < p.specialReadyAt) return { ok: false, reason: "cooldown" };
  p.specialReadyAt = now + tier.cooldown * 1000;
  markAttack(p, now);
  launch(host, p, sp, spTier, o, d, head, spTier.damage * damageMult(p.char.level), sp.speed ?? 24, now);
  return { ok: true };
}

function consumeStack(p: PlayerActor) {
  const item = p.char.hotbar[p.char.selected];
  if (!item) return;
  item.qty -= 1;
  if (item.qty <= 0) p.char.hotbar[p.char.selected] = null;
  p.youDirty = true;
}

function jitter(d: V3, deg: number, rand: () => number): V3 {
  if (deg <= 0) return d;
  const a = ((deg * Math.PI) / 180) * Math.sqrt(rand());
  const phi = rand() * Math.PI * 2;
  // Build an orthonormal basis around d.
  const ref: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let ux = d[1] * ref[2] - d[2] * ref[1], uy = d[2] * ref[0] - d[0] * ref[2], uz = d[0] * ref[1] - d[1] * ref[0];
  const ul = Math.hypot(ux, uy, uz);
  ux /= ul; uy /= ul; uz /= ul;
  const vx = d[1] * uz - d[2] * uy, vy = d[2] * ux - d[0] * uz, vz = d[0] * uy - d[1] * ux;
  const s = Math.sin(a), c = Math.cos(a);
  const cp = Math.cos(phi) * s, sp = Math.sin(phi) * s;
  return [d[0] * c + ux * cp + vx * sp, d[1] * c + uy * cp + vy * sp, d[2] * c + uz * cp + vz * sp];
}

/**
 * What the crosshair is on: the first thing along the camera ray (from `o`, already slid to the head,
 * aimOrigin) within `maxT`: terrain, an intact prop, or an actor as the player saw it (rewound),
 * which is aimed at through its middle. Shots then leave the head toward this point. Projectiles used
 * to ignore actors and aim at the ground or sky behind them: with the camera over the right
 * shoulder, the head-to-there line passed 0.4–0.6 m from the creature under the crosshair, a Hopbit's
 * whole radius (e2e J3.4: 40 bolts at a Hopbit, no hit). Hitscan aimed at an actor's near surface.
 */
function aimPoint(host: CombatHost, p: PlayerActor, o: V3, d: V3, maxT: number, head: V3, terrainStep: number): V3 {
  let t = Math.min(maxT, rayTerrain(host.terrain, o, d, maxT, terrainStep), propOnRay(host, o, d, maxT, behind(o, d, head))?.t ?? Infinity);
  const actor = raycastActors(host, o, d, t, new Set([p.id]), REWIND_MS);
  if (actor) t = actor.deep;
  return [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
}

/**
 * An actor the ray reaches inside the prop that stopped it (at `propIdx`): standing in a prop is no
 * shield (F12). Null when nobody is hit there.
 */
function actorInsideProp(host: CombatHost, propIdx: number, o: V3, d: V3, maxT: number, ignore: Set<string>, rewindMs: number): RayTargetHit | null {
  if (propIdx < 0 || !host.props) return null;
  const hit = raycastActors(host, o, d, maxT, ignore, rewindMs);
  if (!hit) return null;
  return host.props.contains?.(propIdx, [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t]) ? hit : null;
}

function hitscan(host: CombatHost, p: PlayerActor, o: V3, d: V3, maxRange: number, baseDamage: number, def: WeaponDef, tier: TierStats, reach = 1): number | null {
  const fall = (t: number) => falloff(t, def.range * reach, def.falloffTo === undefined ? undefined : def.falloffTo * reach, def.falloffMin);
  const terrainT = rayTerrain(host.terrain, o, d, maxRange, 1.5);
  // An intact breakable in the way stops the shot and takes it instead (destruction.ts).
  const prop = propOnRay(host, o, d, Math.min(maxRange, terrainT));
  const propT = prop ? prop.t : Infinity, propIdx = prop ? prop.index : -1;
  // A Prism Bubble shell in the way (either side) takes the shot.
  const shell = host.bubbles?.cross(o, d, Math.min(maxRange, terrainT, propT)) ?? null;
  const shellT = shell ? shell.t : Infinity;
  const ignore = new Set([p.id]);
  // Someone standing inside the prop that stops the shot is still hit (F12: props are no shield).
  const hit = raycastActors(host, o, d, Math.min(maxRange, terrainT, propT, shellT), ignore, REWIND_MS) ?? (shellT < propT ? null : actorInsideProp(host, propIdx, o, d, Math.min(maxRange, terrainT), ignore, REWIND_MS));
  if (!hit && shell) {
    host.bubbles!.absorb(shell.bubble, baseDamage * fall(shellT));
    return shellT;
  }
  if (!hit) {
    if (propIdx >= 0) host.props!.damage(propIdx, baseDamage * fall(propT), def.destroys, def.id, d, p.id);
    const endT = prop ? propT : terrainT;
    if (endT < maxRange) host.onPropHit?.([o[0] + d[0] * endT, o[1] + d[1] * endT, o[2] + d[2] * endT], def.destroys === "heavy" ? "heavy" : "light", baseDamage);
    return endT === Infinity ? null : endT;
  }
  const f = fall(hit.t);
  const mult = weakMult(hit, tier);
  dealDamage(host, p, hit.actor, baseDamage * f * mult, hit.weak, actorFacingFrom(o, hit.actor));
  return hit.t;
}

function actorFacingFrom(from: V3, target: Actor): V3 {
  const t = actorPos(target);
  return [from[0] - t[0], from[1] - t[1], from[2] - t[2]];
}

/** Line of sight between two points: no terrain, intact breakable or structure in the way (shells aside). */
export function lineOfSight(host: CombatHost, a: V3, b: V3): boolean {
  const v: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l < 1e-6) return true;
  const d: V3 = [v[0] / l, v[1] / l, v[2] / l];
  return rayTerrain(host.terrain, a, d, l, 1) >= l && !propOnRay(host, a, d, l);
}

/** The first Prism Bubble shell between two points, and where along the line it is. */
function shellBetween(host: CombatHost, a: V3, b: V3): { bubble: NonNullable<ReturnType<BubbleHost["between"]>>; at: V3 } | null {
  if (!host.bubbles) return null;
  const v: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const l = Math.hypot(v[0], v[1], v[2]);
  if (l < 1e-6) return null;
  const d: V3 = [v[0] / l, v[1] / l, v[2] / l];
  const hit = host.bubbles.cross(a, d, l);
  return hit ? { bubble: hit.bubble, at: [a[0] + d[0] * hit.t, a[1] + d[1] * hit.t, a[2] + d[2] * hit.t] } : null;
}

/**
 * Stormcoil (content §2.3): the camera ray only picks the first target (generous aim, 0.7 m extra);
 * the bolt is traced from the caster's head on the server and needs a clear line to it, and every
 * jump (to the nearest damageable entity within 6 m that it can see, allies included, never twice)
 * needs a clear line from the previous target (F12 review: it used to trace from the client's origin,
 * up to 7 m from the head, and jumped through cover). A Prism Bubble shell on the chosen line takes
 * that bolt or jump and ends the chain.
 */
function chain(host: CombatHost, p: PlayerActor, o: V3, d: V3, def: WeaponDef, tier: TierStats, lvl: number) {
  const now = host.now();
  const head = headPos(p);
  const skip = behind(o, d, head);
  const terrainT = rayTerrain(host.terrain, o, d, skip + def.range, 1.5);
  const prop = propOnRay(host, o, d, Math.min(skip + def.range, terrainT), skip);
  const aimEnd = Math.min(skip + def.range, terrainT, prop ? prop.t : Infinity);
  let dmg = tier.damage * lvl;
  // First target: closest to the camera ray, in front of the head, within range of the head.
  let first: Actor | null = null;
  let bestT = Infinity;
  for (const a of allActors(host)) {
    if (a.id === p.id || !canHurt(p, a, now, host)) continue;
    const r = a.kind === "player" ? PLAYER_RADIUS + 0.7 : a.radius + 0.7;
    const h = a.kind === "player" ? PLAYER_HEIGHT : a.height;
    const hit = rayCapsule(o, d, aimEnd, capsuleFeet(a, now, REWIND_MS), r, h);
    if (!hit || hit.t < skip || hit.t >= bestT) continue;
    if (dist3(head, chestOf(a)) > def.range + 1) continue;
    bestT = hit.t;
    first = a;
  }
  const points: V3[] = [];
  let end: V3;
  if (first && lineOfSight(host, head, chestOf(first))) {
    const shell = shellBetween(host, head, chestOf(first));
    if (shell) {
      host.bubbles!.absorb(shell.bubble, dmg);
      end = shell.at;
    } else {
      const hitSet = new Set<string>([p.id]);
      let cur: Actor | null = first;
      for (let j = 0; cur && j <= (tier.jumps ?? 2); j++) {
        hitSet.add(cur.id);
        points.push(actorPos(cur));
        dealDamage(host, p, cur, dmg, false, actorFacingFrom(j === 0 ? head : points[j - 1]!, cur));
        dmg *= 0.7;
        const from = chestOf(cur);
        let next: Actor | null = null;
        let nd = 6;
        for (const a of allActors(host)) {
          if (hitSet.has(a.id) || !canHurt(p, a, now, host)) continue;
          const dd = dist3(actorPos(a), actorPos(cur));
          if (dd <= nd && lineOfSight(host, from, chestOf(a))) {
            nd = dd;
            next = a;
          }
        }
        // The jump goes to the nearest visible target; a shell on that line takes it and ends the chain.
        const shellJ = next ? shellBetween(host, from, chestOf(next)) : null;
        if (shellJ) {
          host.bubbles!.absorb(shellJ.bubble, dmg);
          next = null;
        }
        cur = next;
      }
      end = actorPos(first);
    }
  } else {
    // No target (or the first is behind cover): the bolt flies from the head toward the aim point
    // and stops at the first thing in the way; an intact breakable or a bubble shell there takes it.
    const aim: V3 = first ? chestOf(first) : [o[0] + d[0] * aimEnd, o[1] + d[1] * aimEnd, o[2] + d[2] * aimEnd];
    const v: V3 = [aim[0] - head[0], aim[1] - head[1], aim[2] - head[2]];
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    const hd: V3 = [v[0] / l, v[1] / l, v[2] / l];
    const tT = rayTerrain(host.terrain, head, hd, l, 1);
    const pr = propOnRay(host, head, hd, Math.min(l, tT));
    const shell = host.bubbles?.cross(head, hd, Math.min(l, tT, pr ? pr.t : Infinity)) ?? null;
    let t = Math.min(l, tT);
    if (shell) {
      t = shell.t;
      host.bubbles!.absorb(shell.bubble, dmg);
    } else if (pr) {
      t = pr.t;
      if (pr.index >= 0) host.props!.damage(pr.index, dmg, def.destroys, def.id, hd, p.id);
    }
    end = [head[0] + hd[0] * t, head[1] + hd[1] * t, head[2] + hd[2] * t];
    // Where the bolt ends on something, report it like hitscan does (boss-arena cover listens).
    const onSomething = t < l - 1e-3 || (!first && aimEnd < skip + def.range);
    if (!shell && onSomething) host.onPropHit?.(end, def.destroys === "heavy" ? "heavy" : "light", dmg);
  }
  host.broadcastNear("shot", { by: p.id, weapon: WEAPON_INDEX.get(def.id), ox: head[0], oy: head[1], oz: head[2], dx: d[0], dy: d[1], dz: d[2], hit: end, chain: points }, head, 160);
}

function* allActors(host: CombatHost): Iterable<Actor> {
  yield* host.players();
  yield* host.npcs();
}

/** Riverstaff swings that hit, in a row (a miss or a pause longer than this resets the count). */
const STAFF_COMBO_MS = 1500;
const staffHits = new WeakMap<PlayerActor, { n: number; at: number }>();

/** Riverstaff knockback (content §2.3): only every 3rd hit in a row knocks back. */
function staffCombo(p: PlayerActor, hit: boolean, now: number): number | undefined {
  const prev = staffHits.get(p);
  const n = hit ? (prev && now - prev.at <= STAFF_COMBO_MS ? prev.n : 0) + 1 : 0;
  staffHits.set(p, { n: n % 3, at: now });
  return n === 3 ? selectedWeapon(p).tier.knockback : undefined;
}

export function melee(host: CombatHost, p: PlayerActor, heavy: boolean): FireResult {
  const now = host.now();
  const { def, tier } = selectedWeapon(p);
  const meleeDef = def.delivery === "melee" ? def : WEAPONS[0]!;
  const meleeTier = def.delivery === "melee" ? tier : WEAPONS[0]!.tiers[0]!;
  // Heavy attacks need a server-timed charge (the `charge` start message) and respect cooldowns.
  let useHeavy = heavy && meleeTier.heavy !== undefined && p.chargeStartedAt > 0 && now - p.chargeStartedAt >= (meleeTier.heavyTime ?? 1) * 1000 * 0.9;
  if (useHeavy && meleeTier.cooldown && now < p.specialReadyAt) useHeavy = false;
  p.chargeStartedAt = 0;
  if (heavy && !useHeavy) return { ok: false, reason: "not charged" };
  const res = consumeAttack(p, meleeDef, meleeTier, now, 1, host);
  if (!res.ok) return res;
  // The Blade branch (tree): harder hits, more targets in a wider arc, heavy attacks back sooner.
  const build = buildStats(p.char.tree);
  if (useHeavy && meleeTier.cooldown) p.specialReadyAt = now + meleeTier.cooldown * 1000 * build.heavyCooldown;
  const lvl = damageMult(p.char.level) * build.meleeDamage;
  const arc = Math.min(360, (meleeDef.arc ?? 90) + build.meleeArc);
  const pos = actorPos(p);
  const facing: V3 = [p.state.fx, p.state.fy, p.state.fz];
  const dmg = (useHeavy ? meleeTier.heavy! : meleeTier.damage) * lvl;
  const targets: { a: Actor; d: number }[] = [];
  for (const a of allActors(host)) {
    if (a.id === p.id) continue;
    if (!canHurt(p, a, now, host)) continue;
    const ap = positionAgo(a, now, REWIND_MS);
    if (!inMeleeArc(pos, facing, ap, meleeDef.range, arc)) continue;
    if (wallBetween(host, chestOf(p), chestOf(a))) continue; // not through a wall (D-zones-3)
    targets.push({ a, d: dist3(pos, ap) });
  }
  targets.sort((x, y) => x.d - y.d);
  const slam = useHeavy && !!meleeTier.radius;
  const kb = meleeDef.id === "riverstaff" ? staffCombo(p, targets.length > 0, now) : meleeTier.knockback;
  if (!slam) for (const t of targets.slice(0, (meleeDef.maxTargets ?? 1) + build.meleeTargets)) dealDamage(host, p, t.a, dmg, false, actorFacingFrom(pos, t.a), kb);
  // Hammer slam replaces the arc: radius damage around the attacker.
  if (slam && meleeTier.radius) {
    for (const a of allActors(host)) {
      if (a.id === p.id) continue;
      const d = dist3(pos, actorPos(a));
      if (d > meleeTier.radius || wallBetween(host, chestOf(p), chestOf(a))) continue; // not through a wall (D-zones-3)
      dealDamage(host, p, a, dmg * (d <= meleeTier.radius / 2 ? 1 : 0.5), false, actorFacingFrom(pos, a));
    }
  }
  // Breakable props in the arc (or the slam ring) take the hit too; heavy attacks are heavy class
  // (the axe's charged chop), fists break nothing (destruction.ts).
  const propCls: Destroys = useHeavy ? "heavy" : meleeDef.destroys;
  if (slam) host.props?.splash(pos, meleeTier.radius!, dmg, propCls, meleeDef.id, p.id, undefined, (c) => wallBetween(host, chestOf(p), c));
  else host.props?.arc(pos, facing, meleeDef.range, arc, dmg, propCls, meleeDef.id, p.id);
  const reach: V3 = [pos[0] + facing[0] * meleeDef.range, pos[1] + facing[1] * meleeDef.range, pos[2] + facing[2] * meleeDef.range];
  host.onPropHit?.(reach, useHeavy || meleeDef.destroys === "heavy" ? "heavy" : "light", dmg);
  host.broadcastNear("swing", { by: p.id, weapon: WEAPON_INDEX.get(meleeDef.id), heavy: useHeavy, hits: targets.length }, pos, 120);
  return { ok: true };
}

/** Apply damage with block, armour and the safe-zone/protection rules. */
export function dealDamage(host: CombatHost, attacker: PlayerActor | NpcActor | null, target: Actor, amount: number, weak: boolean, fromDir?: V3, knockback?: number): boolean {
  const now = host.now();
  if (!canHurt(attacker, target, now, host)) return false;
  // Admin god mode (D-admin-1): the admin takes nothing. It changes nothing about who the admin can hurt.
  if (target.kind === "player" && adminSwitch(target, "god")) return false;
  let dmg = amount;
  if (target.kind === "player") {
    if (target.blocking && fromDir) {
      const { tier, def } = selectedWeapon(target);
      if (def.delivery === "melee" && tier.block && tier.level <= target.char.level) {
        const f: V3 = [target.state.fx, target.state.fy, target.state.fz];
        const l = Math.hypot(fromDir[0], fromDir[1], fromDir[2]) || 1;
        const fl = Math.hypot(f[0], f[1], f[2]); // facing's direction only (D-security-7); zero length never blocks
        const cos = fl > 1e-3 ? (f[0] * fromDir[0] + f[1] * fromDir[1] + f[2] * fromDir[2]) / (l * fl) : -1;
        if (cos >= Math.cos((60 * Math.PI) / 180)) dmg *= 1 - Math.min(BLOCK_CAP, tier.block + buildStats(target.char.tree).block); // Iron Guard (tree)
      }
    }
    target.combatUntil = now + COMBAT_TAG_MS;
    target.logoutEndsAt = null; // damage cancels logout
    if (attacker) target.lastDamagedBy = attacker.id;
    // A ward (Glasswing Ward) takes what an attacker deals first; falls and admin damage pass.
    if (attacker && host.wards) {
      dmg = host.wards.absorb(target, dmg, attacker);
      if (dmg <= 0) return false;
    }
  } else {
    immuneWhy.reason = null;
    dmg = target.mitigate ? target.mitigate(dmg, weak, fromDir, attacker, immuneWhy) : dmg * (target.armour ?? 1);
    if (dmg <= 0) {
      // Landed but did nothing (spawning, evading home, a shield, a boss out of reach): say so to the
      // attacker, or the shot looks like a miss ("weapons don't work"). The NPC names the cause.
      if (attacker?.kind === "player") attacker.client?.send("immune", { target: target.id, reason: immuneWhy.reason ?? "invulnerable" });
      return false;
    }
  }
  dmg = Math.max(1, Math.round(dmg));
  const hpBefore = target.state.hp;
  target.state.hp = Math.max(0, hpBefore - dmg);
  // A duel's blow that would kill knocks out instead (duels.ts): nobody dies or drops anything. Asked
  // before Last Breath, so a duel never spends the real cooldown.
  if (target.kind === "player" && target.state.hp <= 0 && host.duels) {
    target.state.hp = 1; // first: the duel's end heals the fighters from here
    if (!host.duels.knockOut(target, attacker)) target.state.hp = 0;
  }
  // Last Breath (tree): a blow from someone that would kill leaves 1 HP, once per its cooldown.
  if (target.kind === "player" && attacker && target.state.hp <= 0 && hpBefore > 1) {
    const s = buildStats(target.char.tree).lastBreathS;
    if (s > 0 && now >= (target.lastBreathReadyAt ?? 0)) {
      target.state.hp = 1;
      target.lastBreathReadyAt = now + s * 1000;
      target.client?.send("toast", { text: "Last Breath!", kind: "warn" });
    }
  }
  // NPC credit counts HP actually removed (an overkill hit can't outrank earlier damage).
  if (target.kind === "npc") target.onDamaged?.(hpBefore - target.state.hp, attacker?.id ?? "");
  const tp = actorPos(target);
  // Knockback: the shove direction (away from the attacker) rides on the hit; the victim's client
  // applies it, and the server widens that player's movement budget so the shove isn't "corrected".
  let kx = 0, ky = 0, kz = 0;
  if (knockback && fromDir) {
    const l = Math.hypot(fromDir[0], fromDir[1], fromDir[2]) || 1;
    kx = +(-fromDir[0] / l).toFixed(3);
    ky = +(-fromDir[1] / l).toFixed(3);
    kz = +(-fromDir[2] / l).toFixed(3);
    if (target.kind === "player") noteKnockback(target, knockback, now);
  }
  host.broadcastNear("hit", { attacker: attacker?.id ?? "", target: target.id, amount: dmg, weak, kind: target.kind, x: tp[0], y: tp[1], z: tp[2], kb: knockback ?? 0, kx, ky, kz }, tp, 120, [target.id, attacker?.id ?? ""]);
  host.onDamage(target, dmg, attacker, weak);
  return true;
}

/** Filled by an NPC's mitigate when a hit deals nothing (reused: dealDamage is synchronous). */
const immuneWhy: ImmuneWhy = { reason: null };

/**
 * Splash damage around a point (friendly fire on; the owner takes half). `quiet`: no `explode`
 * message (spells send their own event; a `weaponIndex` of -1 is no weapon: heavy destruction).
 */
export function explode(host: CombatHost, owner: PlayerActor | NpcActor, at: V3, radius: number, damage: number, weaponIndex: number, exclude?: string, excludeProp?: number, quiet = false) {
  // Prism Bubble shells: decide who (and which props) they shelter before charging any of them.
  const shield = splashShield(host.bubbles, at);
  const hits: { a: Actor; d: number }[] = [];
  for (const a of allActors(host)) {
    if (a.id === exclude) continue;
    const d = dist3(at, actorPos(a));
    if (d > radius + 0.5) continue;
    if (shield.blocks(chestOf(a))) continue;
    // A structure between the blast and the victim shelters it (D-zones-3; breakables don't).
    if (wallBetween(host, at, chestOf(a))) continue;
    hits.push({ a, d });
  }
  for (const { a, d } of hits) {
    let dmg = damage * splashFalloff(Math.max(0, d - 0.5), radius);
    if (a.id === owner.id) dmg *= 0.5;
    if (dmg > 0) dealDamage(host, owner, a, dmg, false, [at[0] - actorPos(a)[0], at[1] - actorPos(a)[1], at[2] - actorPos(a)[2]], 4);
  }
  host.onPropHit?.(at, "heavy", damage);
  // Breakable props in the blast (NPC blasts count as heavy too); not through a shell.
  const w = WEAPONS[weaponIndex];
  host.props?.splash(at, radius, damage, owner.kind === "npc" ? "heavy" : (w?.destroys ?? "heavy"), w?.id ?? "", playerId(owner), excludeProp, (c) => shield.blocks(c) || wallBetween(host, at, c));
  shield.charge((b) => damage * splashFalloff(Math.max(0, dist3(at, b.c) - b.r), radius));
  if (!quiet) host.broadcastNear("explode", { id: 0, x: at[0], y: at[1], z: at[2], radius, weapon: weaponIndex }, at, 200);
}

const projectileLists = new WeakMap<CombatHost, Projectile[]>();
export function projectiles(host: CombatHost): Projectile[] {
  let l = projectileLists.get(host);
  if (!l) {
    l = [];
    projectileLists.set(host, l);
  }
  return l;
}

/** Advance projectiles by dt seconds; resolve hits, splash, fuses. */
export function stepProjectiles(host: CombatHost, dt: number) {
  const list = projectiles(host);
  const now = host.now();
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]!;
    if (p.fuseAt !== null && now >= p.fuseAt) {
      explode(host, p.owner, p.pos, p.tier.radius ?? 4, p.damage, WEAPON_INDEX.get(p.weapon.id) ?? 0);
      list.splice(i, 1);
      continue;
    }
    if (p.stuck) continue;
    const up = upOf(p.pos);
    p.vel[0] -= up[0] * p.gravity * dt;
    p.vel[1] -= up[1] * p.gravity * dt;
    p.vel[2] -= up[2] * p.gravity * dt;
    const full = Math.hypot(p.vel[0], p.vel[1], p.vel[2]) * dt;
    const d: V3 = [p.vel[0] * dt / full, p.vel[1] * dt / full, p.vel[2] * dt / full];
    // A tick's segment never reaches past the projectile's range: nothing is hit beyond it.
    const step = p.fuseAt === null ? Math.min(full, p.maxDist - p.travelled) : full;
    if (step <= 1e-6) {
      list.splice(i, 1);
      continue;
    }
    if (!advance(host, p, d, step, now)) list.splice(i, 1);
    else if (!p.stuck && p.travelled >= p.maxDist - 1e-6) list.splice(i, 1);
  }
}

/**
 * Move a projectile `step` metres along `d`, resolving collisions nearest first: an actor, a Prism
 * Bubble shell, an intact breakable, then terrain. A piercing bolt carries on through the rest of the
 * segment after each actor it pierces (F12 review: it used to jump the whole step, skipping a shell
 * just behind the first victim). Returns false when the projectile is gone; grenades stop (stuck)
 * against shells, props and terrain and wait for their fuse.
 */
function advance(host: CombatHost, p: Projectile, d: V3, step: number, now: number): boolean {
  const wi = WEAPON_INDEX.get(p.weapon.id) ?? 0;
  const splash = p.tier.splash && p.tier.radius ? p.tier.splash : 0;
  const burst = (at: V3) => host.broadcastNear("explode", { id: p.id, x: at[0], y: at[1], z: at[2], radius: 0, weapon: wi }, at, 200);
  const moveTo = (t: number) => {
    p.pos = [p.pos[0] + d[0] * t, p.pos[1] + d[1] * t, p.pos[2] + d[2] * t];
    p.travelled += t;
  };
  let left = step;
  for (let guard = 0; guard < 8 && left > 1e-6; guard++) {
    const o = p.pos;
    const terrainT = rayTerrain(host.terrain, o, d, left, 0.75);
    // Intact breakables stop projectiles like terrain does (destruction.ts).
    const prop = propOnRay(host, o, d, Math.min(left, terrainT));
    const propT = prop ? prop.t : Infinity, propIdx = prop ? prop.index : -1;
    // A Prism Bubble shell stops the projectile where it crosses (rockets burst against it).
    const shell = host.bubbles?.cross(o, d, Math.min(left, terrainT, propT)) ?? null;
    const shellT = shell ? shell.t : Infinity;
    const sh = shell ? shell.bubble : null;
    const hit = raycastActors(host, o, d, Math.min(left, terrainT, propT, shellT), p.hit, 0) ?? (propT < left && propT < shellT ? actorInsideProp(host, propIdx, o, d, Math.min(left, terrainT), p.hit, 0) : null);
    if (hit) {
      p.hit.add(hit.actor.id);
      const at: V3 = [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t];
      if (p.fuseAt === null) {
        const mult = weakMult(hit, p.tier);
        const applied = dealDamage(host, p.owner, hit.actor, p.damage * mult, hit.weak, [o[0] - at[0], o[1] - at[1], o[2] - at[2]]);
        // Burn refreshes, never stacks; NPCs burn too (F12 review).
        if (applied && p.tier.burn) {
          if (hit.actor.kind === "player") hit.actor.burn = { perSec: p.tier.burn, until: now + 3000, by: p.owner.id };
          else npcBurns(host).set(hit.actor, { perSec: p.tier.burn, until: now + 3000, by: p.owner.id, acc: 0 });
        }
        // The direct-hit number already includes the blast for the victim (content.md §2.3).
        if (splash) explode(host, p.owner, at, p.tier.radius!, splash, wi, hit.actor.id);
        if (p.pierceLeft <= 0) {
          burst(at);
          return false;
        }
        p.pierceLeft--;
      }
      // Pierced (or a grenade rolling past someone): carry on from just beyond the hit.
      const t = Math.min(left, hit.t + 0.01);
      moveTo(t);
      left -= t;
      continue;
    }
    if (sh) {
      const at: V3 = [o[0] + d[0] * shellT, o[1] + d[1] * shellT, o[2] + d[2] * shellT];
      if (p.fuseAt !== null) {
        // Grenades stop against the shell and wait for the fuse on the side they came from.
        moveTo(Math.max(0, shellT - 0.2));
        p.stuck = true;
        return true;
      }
      // The direct number includes the blast (content §2.3): the shell takes the rest from the splash.
      host.bubbles!.absorb(sh, p.damage - splash);
      const back: V3 = [at[0] - d[0] * 0.05, at[1] - d[1] * 0.05, at[2] - d[2] * 0.05];
      if (splash) explode(host, p.owner, back, p.tier.radius!, splash, wi);
      else burst(at);
      return false;
    }
    if (prop && propT < left && propT <= terrainT) {
      // A structure: the burst stays on the near side of the wall, so its blast lines start outside it.
      const back = propIdx === WALL_HIT ? 0.05 : 0;
      const at: V3 = [o[0] + d[0] * (propT - back), o[1] + d[1] * (propT - back), o[2] + d[2] * (propT - back)];
      if (p.fuseAt !== null) {
        // Grenades stop against the prop (or wall) and wait for the fuse.
        moveTo(Math.max(0, propT - 0.2));
        p.stuck = true;
        return true;
      }
      if (propIdx >= 0) host.props!.damage(propIdx, p.damage, p.weapon.destroys, p.weapon.id, d, playerId(p.owner));
      if (splash) explode(host, p.owner, at, p.tier.radius!, splash, wi, undefined, propIdx >= 0 ? propIdx : undefined);
      else host.onPropHit?.(at, p.weapon.destroys === "heavy" ? "heavy" : "light", p.damage);
      burst(at);
      return false;
    }
    if (terrainT < left) {
      const at: V3 = [o[0] + d[0] * terrainT, o[1] + d[1] * terrainT, o[2] + d[2] * terrainT];
      if (p.fuseAt !== null) {
        moveTo(terrainT);
        p.stuck = true;
        return true;
      }
      if (splash) explode(host, p.owner, at, p.tier.radius!, splash, wi);
      else {
        host.onPropHit?.(at, p.weapon.destroys === "heavy" ? "heavy" : "light", p.damage);
        burst(at);
      }
      return false;
    }
    moveTo(left);
    left = 0;
  }
  return true;
}

const burnAcc = new WeakMap<PlayerActor, number>();
/** Fractional HP of out-of-combat regeneration not yet paid (#77). */
const regenAcc = new WeakMap<PlayerActor, number>();

/** Burning NPCs per room (Emberglass): the attacker's session id gets the credit. */
const npcBurnLists = new WeakMap<CombatHost, Map<NpcActor, { perSec: number; until: number; by: string; acc: number }>>();
function npcBurns(host: CombatHost) {
  let m = npcBurnLists.get(host);
  if (!m) npcBurnLists.set(host, (m = new Map()));
  return m;
}

/** Per-tick effects: burn (players and NPCs), heals over time, out-of-combat regeneration (#77). */
export function stepEffects(host: CombatHost, dt: number) {
  const now = host.now();
  const burning = npcBurnLists.get(host);
  if (burning?.size) {
    for (const [n, b] of burning) {
      if (n.state.hp <= 0 || now > b.until) {
        burning.delete(n);
        continue;
      }
      b.acc += b.perSec * dt;
      if (b.acc + 1e-6 >= 1) {
        const whole = Math.floor(b.acc + 1e-6);
        b.acc -= whole;
        let by: PlayerActor | null = null;
        for (const x of host.players()) if (x.id === b.by) by = x;
        dealDamage(host, by, n, whole, false);
      }
    }
  }
  for (const p of host.players()) {
    if (p.dead) continue;
    if (p.burn) {
      if (now > p.burn.until) p.burn = null;
      else {
        // Accumulate fractional burn so a 4/s burn deals 4/s, not 1 per tick.
        const acc = (burnAcc.get(p) ?? 0) + p.burn.perSec * dt;
        if (acc >= 1) {
          const by = [...host.players()].find((x) => x.id === p.burn!.by) ?? null;
          dealDamage(host, by, p, Math.floor(acc), false);
          burnAcc.set(p, acc - Math.floor(acc));
        } else burnAcc.set(p, acc);
      }
    }
    if (p.heals.length) {
      const mh = playerMaxHp(p.char);
      let add = 0;
      p.heals = p.heals.filter((h) => {
        if (h.left === undefined) {
          if (now > h.until) return false;
          add += h.perSec * dt;
          return true;
        }
        // Heals that know their total pay exactly that, however the ticks fall.
        const amt = Math.min(h.left, h.perSec * dt);
        h.left -= amt;
        add += amt;
        return h.left > 1e-6 && now <= h.until + 1000;
      });
      // Accumulate fractional healing so a 40 HP tonic heals 40, independent of tick length.
      p.healAcc += add;
      const whole = Math.floor(p.healAcc + 1e-6); // 40 × 0.75 must come to 30, not 29.999…
      if (whole > 0) {
        p.healAcc -= whole;
        if (p.state.hp < mh) p.state.hp = Math.min(mh, p.state.hp + whole);
      }
    }
    // Out of combat (no hit taken or dealt for the combat tag, REGEN.DELAY_S, and no boss fight or defend
    // attempt holding it, holdRegen): slow regeneration.
    const mh = playerMaxHp(p.char);
    if (p.state.hp > 0 && p.state.hp < mh && now >= p.combatUntil && now >= (p.noRegenUntil ?? 0) && !p.burn) {
      const acc = (regenAcc.get(p) ?? 0) + mh * REGEN.PER_SEC * dt;
      const whole = Math.floor(acc + 1e-6);
      regenAcc.set(p, acc - whole);
      if (whole > 0) p.state.hp = Math.min(mh, p.state.hp + whole);
    } else regenAcc.delete(p);
  }
}
