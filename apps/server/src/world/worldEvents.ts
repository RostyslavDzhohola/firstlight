// World events (lane worlds, 2026-11-23; content/worldEvents.ts): one scheduler per room. Every
// WORLD_EVENT_RULES.gapS (random in the range) a public event starts somewhere on the body, near one of
// its wild sites and never in a safe zone, near one, or in the boss arena; everyone on the body hears
// it (`worldEvent` message, a `news` line for the feed) and players arriving later get a `worldEvents` snapshot.
//
// The kinds (one at a time per room):
//   skyfall  falling (the trail) → live (guards round the cache) → done when every guard is down:
//            paid to everyone who hurt a guard or stands within helpRadius of the cache.
//   surge    waiting (a ring) → live once a player steps in: waves of base + perPlayer × players inside
//            (capped), the next when the last is cleared; done after the last wave: paid to all inside
//            (and helpers within 1.5 × the ring). Failed when the ring stays empty for graceS or the
//            whole surge runs past limitS.
//   herd     live from the start: a woolback herd walks `distM` with Dusk Wolves after it; a wolf
//            takes one every biteS while any wolf lives. Done when it arrives with `keep` or more:
//            paid to wolf hunters and everyone near the herd. Failed below `keep`.
// Nobody coming ends it cleanly ("gone"): its creatures dissolve, nothing pays. Players leaving
// change nothing but who can be paid (only players still in the room, alive, get a share).
// Event creatures are `spawned: {reason: "event"}`: no XP, coins or drops per kill (rewards.ts);
// the event's share is the reward. Shares are content/worldEvents.ts, priced by `pnpm balance`.
//
// Admin: `admin {cmd: "worldEvent", args: {start?: kind, end?: true}}` starts one now (or ends it).

import { z } from "zod";
import { NPC_DEFS, NPC_INDEX } from "@firstlight/shared/content/npcs";
import { bossArena } from "@firstlight/shared/content/arenas";
import { offsetDir } from "@firstlight/shared/content/places";
import {
  WORLD_EVENT_BODIES, worldEventCoins, worldEventFlavour, worldEventKinds, worldEventXp, type WorldEventKind,
} from "@firstlight/shared/content/worldEvents";
import type { WorldEventMsg } from "@firstlight/shared/net/protocol";
import { PF } from "@firstlight/shared/net/schema";
import { lavaAt } from "@firstlight/shared/planet/lava";
import { nearSafeZone } from "@firstlight/shared/planet/zones";
import { wildSiteAt, wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import { actorPos, type PlayerActor } from "./actors.ts";
import type { BodyRoom } from "./BodyRoom.ts";
import { emitGameEvent, onGameEvent } from "./events.ts";
import type { V3 } from "./geometry.ts";
import { npcSystemOf } from "./npc/index.ts";
import { recipientOf, stillEligible } from "./npc/payouts.ts";
import { MODE, type Npc } from "./npc/npc.ts";
import type { RoomSystem } from "./systems.ts";

export const WORLD_EVENT_RULES = {
  /** Scales every event clock (gaps, waits, waves, walks). Tests shrink it; 1 in play. */
  timeScale: 1,
  /** The first event after a room opens, and the gap between one ending and the next starting (s). */
  firstAfterS: 90,
  gapS: [240, 480] as [number, number],
  /** Rooms with no players but test accounts and load bots start nothing. */
  /** Placement: this far from a wild site's centre (m), off safe zones by safeMargin, off the arena by arenaClear. */
  siteMin: 45,
  siteMax: 85,
  safeMargin: 60,
  arenaClear: 40,
  /** A finished event's marker stays this long (s) before it is dropped. */
  lingerS: 15,
  skyfall: { fallS: 20, radius: 6, helpRadius: 30, waitS: 300, maxS: 900 },
  surge: { radius: 16, waitS: 300, waves: 4, base: 2, perPlayer: 1, cap: 8, waveGapS: 4, graceS: 15, limitS: 300 },
  herd: { size: 6, wolves: 3, distM: 170, speed: 1.5, radius: 30, biteS: 13, keep: 3, maxS: 360 },
};

type State = WorldEventMsg["state"];

interface LiveEvent {
  id: string;
  kind: WorldEventKind;
  name: string;
  blurb: string;
  level: number;
  near: string | null;
  state: State;
  /** Ground point: the landing spot, the ring's centre, or the herd's middle now. */
  pos: V3;
  /** `pos` as last told to everyone (a herd's marker moves on when it is 2 m from this). */
  sentPos?: V3;
  radius: number;
  from?: V3;
  to?: V3;
  startedAt: number;
  /** falling: when it lands; waiting/live: when it ends if nobody comes. */
  endsAt: number;
  /** Hard stop for live events (a fight that never ends). */
  stopAt: number;
  progress: number;
  goal: number;
  /** Creatures it raised: guards, waves, wolves. */
  npcs: Set<string>;
  /** The herd (woolbacks), in formation order. */
  herd: string[];
  /** Sessions that hurt one of its creatures. */
  helpers: Set<string>;
  inside: number;
  wave: number;
  waveAt: number;
  emptySince: number;
  nextBiteAt: number;
  /** When a finished event's marker is dropped. */
  dropAt: number;
}

const ms = (s: number) => Math.max(1, Math.round(s * 1000 * WORLD_EVENT_RULES.timeScale));
const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
const unit = (v: readonly number[]): V3 => {
  const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1;
  return [v[0]! / l, v[1]! / l, v[2]! / l];
};

export class WorldEventSystem implements RoomSystem {
  readonly room: BodyRoom;
  readonly events = new Map<string, LiveEvent>();
  private nextAt: number;
  private seq = 0;
  private acc = 0;
  private readonly off: () => void;
  /** Tests: a fixed random source for placement. */
  rng: () => number = Math.random;

  constructor(room: BodyRoom) {
    this.room = room;
    this.nextAt = Date.now() + ms(WORLD_EVENT_RULES.firstAfterS);
    room.onMessage("worldEventSync", z.object({}).passthrough().optional(), (c) => this.syncTo(c.sessionId));
    this.off = onGameEvent(room, (e) => {
      if (e.type !== "damage" || e.targetKind !== "npc" || e.attackerKind !== "player" || !e.attackerId) return;
      for (const ev of this.events.values()) if (ev.npcs.has(e.targetId)) ev.helpers.add(e.attackerId);
    });
  }

  get body() {
    return this.room.bodyDef.id;
  }

  // ------------------------------------------------------------------------------ scheduling

  tick(dtMs: number, now: number) {
    this.acc += dtMs;
    if (this.acc < 250) return;
    this.acc = 0;
    for (const ev of [...this.events.values()]) this.step(ev, now);
    const live = [...this.events.values()].some((e) => e.state === "falling" || e.state === "waiting" || e.state === "live");
    if (!live && now >= this.nextAt && this.people() > 0) {
      const kinds = worldEventKinds(this.body);
      const kind = kinds[Math.floor(this.rng() * kinds.length)];
      if (kind) this.start(kind, now);
      if (this.nextAt <= now) this.nextAt = now + ms(WORLD_EVENT_RULES.firstAfterS); // nowhere to put one: try later
    }
  }

  /** Players who count for starting an event (not load bots or our test accounts). */
  private people(): number {
    let n = 0;
    for (const a of this.room.actors.values()) if (!a.identity.loadtest && !a.identity.test) n++;
    return n;
  }

  /** Start an event of `kind` now (the scheduler, or an admin). Null when the body has no spot for it. */
  start(kind: WorldEventKind, now = Date.now()): LiveEvent | null {
    if (!WORLD_EVENT_BODIES[this.body]?.kinds.includes(kind)) return null;
    const spot = this.pickSpot(kind === "herd");
    if (!spot) return null;
    const f = worldEventFlavour(this.body, kind);
    const R = WORLD_EVENT_RULES;
    const ev: LiveEvent = {
      id: `e${++this.seq}`, kind, name: f.name, blurb: f.blurb, level: spot.level, near: spot.near, state: "live",
      pos: spot.pos, radius: 0, startedAt: now, endsAt: 0, stopAt: 0, progress: 0, goal: 0, npcs: new Set(), herd: [], helpers: new Set(),
      inside: 0, wave: 0, waveAt: 0, emptySince: 0, nextBiteAt: 0, dropAt: 0,
    };
    if (kind === "skyfall") {
      ev.state = "falling";
      ev.radius = R.skyfall.radius;
      ev.endsAt = now + ms(R.skyfall.fallS);
      // The trail starts high over a point 400 m off, so it is seen coming down from far away.
      const up = unit(spot.pos);
      const off = offsetDir(up, 260 * (this.rng() - 0.5), 400, this.room.bodyDef.radius);
      const h = this.room.bodyDef.radius + 600;
      ev.from = [off[0] * h, off[1] * h, off[2] * h];
    } else if (kind === "surge") {
      ev.state = "waiting";
      ev.radius = R.surge.radius;
      ev.endsAt = now + ms(R.surge.waitS);
      ev.goal = R.surge.waves;
    } else {
      ev.radius = R.herd.radius;
      ev.from = spot.pos;
      ev.to = spot.to!;
      ev.goal = R.herd.size;
      ev.endsAt = now + Math.round((R.herd.distM / R.herd.speed) * 1000 * R.timeScale);
      ev.stopAt = now + ms(R.herd.maxS);
      ev.nextBiteAt = now + ms(R.herd.biteS);
      this.raiseHerd(ev, now);
    }
    this.events.set(ev.id, ev);
    this.nextAt = Number.POSITIVE_INFINITY; // the next is scheduled when this one ends
    this.broadcast(ev);
    const where = ev.near ? ` near ${ev.near}` : "";
    this.room.broadcast("toast", { text: `${ev.name}${where} · level ${ev.level} · ${ev.blurb}`, kind: "info" });
    emitGameEvent(this.room, { type: "worldEvent", eventId: ev.id, kind, state: ev.state, pos: ev.pos, playerIds: [] });
    return ev;
  }

  /**
   * A spot 45–85 m off one of the body's wild sites (picked at random), on dry ground, outside the
   * site's footprint, off every safe zone by safeMargin and off the boss arena by arenaClear. A herd
   * also needs its goal `distM` away under the same rules. Null after 40 tries.
   */
  pickSpot(herd: boolean): { pos: V3; level: number; near: string; to?: V3 } | null {
    const terrain = this.room.terrain;
    if (!terrain) return null;
    const sites = wildSitePlacements(terrain);
    if (!sites.length) return null;
    const R = this.room.bodyDef.radius;
    for (let tries = 0; tries < 40; tries++) {
      const ws = sites[Math.floor(this.rng() * sites.length)]!;
      const a = this.rng() * Math.PI * 2;
      const d = WORLD_EVENT_RULES.siteMin + this.rng() * (WORLD_EVENT_RULES.siteMax - WORLD_EVENT_RULES.siteMin);
      const dir = offsetDir(ws.dir, Math.cos(a) * d, Math.sin(a) * d, R);
      const pos = this.room.snapToGround([dir[0] * R, dir[1] * R, dir[2] * R]);
      if (!this.goodSpot(pos)) continue;
      const out = { pos, level: ws.site.levels[1], near: ws.site.name };
      if (!herd) return out;
      const b = this.rng() * Math.PI * 2;
      const D = WORLD_EVENT_RULES.herd.distM;
      const td = offsetDir(unit(pos), Math.cos(b) * D, Math.sin(b) * D, R);
      const to = this.room.snapToGround([td[0] * R, td[1] * R, td[2] * R]);
      const mid = this.room.snapToGround([(pos[0] + to[0]) / 2, (pos[1] + to[1]) / 2, (pos[2] + to[2]) / 2]);
      if (this.goodSpot(to) && this.goodSpot(mid)) return { ...out, to };
    }
    return null;
  }

  /** Dry (no water, no lava), off safe zones and the arena, not on a wild site's footprint. */
  goodSpot(p: V3): boolean {
    const terrain = this.room.terrain;
    const body = this.room.bodyDef;
    const r = Math.hypot(p[0], p[1], p[2]);
    if (r - body.radius < body.waterLevel + 1) return false;
    if (lavaAt(body, p[0], p[1], p[2], r - body.radius)) return false;
    if (nearSafeZone(body, p[0], p[1], p[2], WORLD_EVENT_RULES.safeMargin)) return false;
    const arena = bossArena(terrain);
    if (arena && dist(arena.centre, p) < arena.radius + WORLD_EVENT_RULES.arenaClear) return false;
    if (wildSiteAt(terrain, p[0], p[1], p[2], 8)) return false;
    return true;
  }

  // ------------------------------------------------------------------------------ steps

  private step(ev: LiveEvent, now: number) {
    if (ev.dropAt) {
      if (now >= ev.dropAt) this.events.delete(ev.id);
      return;
    }
    if (ev.kind === "skyfall") this.stepSkyfall(ev, now);
    else if (ev.kind === "surge") this.stepSurge(ev, now);
    else this.stepHerd(ev, now);
  }

  private stepSkyfall(ev: LiveEvent, now: number) {
    const R = WORLD_EVENT_RULES.skyfall;
    if (ev.state === "falling") {
      if (now < ev.endsAt) return;
      ev.state = "live";
      ev.endsAt = now + ms(R.waitS);
      ev.stopAt = now + ms(R.maxS);
      const guards = WORLD_EVENT_BODIES[this.body]!.guards;
      guards.forEach((kind, i) => {
        const a = (i / guards.length) * Math.PI * 2;
        const r = i === 0 ? 3 : 7;
        const n = this.raise(ev, kind, i === 0 ? ev.level : Math.max(1, ev.level - 1), this.around(ev.pos, Math.cos(a) * r, Math.sin(a) * r), now, 8);
        if (n) ev.goal++;
      });
      this.broadcast(ev);
      emitGameEvent(this.room, { type: "worldEvent", eventId: ev.id, kind: ev.kind, state: ev.state, pos: ev.pos, playerIds: [] });
      return;
    }
    const down = ev.goal - this.alive(ev);
    if (down !== ev.progress) {
      ev.progress = down;
      this.broadcast(ev);
    }
    if (ev.goal > 0 && down >= ev.goal) {
      const near = this.playersWithin(ev.pos, R.helpRadius);
      return this.finish(ev, "done", now, this.paidSet(ev, near, R.helpRadius * 2));
    }
    // Somebody near keeps it open; with nobody near, the wait runs out and it's gone.
    if (this.playersWithin(ev.pos, R.helpRadius * 2).length) ev.endsAt = Math.max(ev.endsAt, now + ms(60));
    if (now >= ev.endsAt || now >= ev.stopAt) this.finish(ev, ev.helpers.size ? "failed" : "gone", now, []);
  }

  private stepSurge(ev: LiveEvent, now: number) {
    const R = WORLD_EVENT_RULES.surge;
    const inside = this.playersWithin(ev.pos, ev.radius);
    if (inside.length !== ev.inside) {
      ev.inside = inside.length;
      this.broadcast(ev);
    }
    if (ev.state === "waiting") {
      if (inside.length) {
        ev.state = "live";
        ev.stopAt = now + ms(R.limitS);
        ev.endsAt = ev.stopAt;
        ev.waveAt = now;
        this.broadcast(ev);
        emitGameEvent(this.room, { type: "worldEvent", eventId: ev.id, kind: ev.kind, state: ev.state, pos: ev.pos, playerIds: [] });
      } else if (now >= ev.endsAt) return this.finish(ev, "gone", now, []);
      else return;
    }
    if (!inside.length) {
      ev.emptySince ||= now;
      if (now - ev.emptySince > ms(R.graceS)) return this.finish(ev, "failed", now, []);
    } else ev.emptySince = 0;
    if (now >= ev.stopAt) return this.finish(ev, "failed", now, []);
    const alive = this.alive(ev);
    if (alive === 0 && ev.wave >= R.waves) return this.finish(ev, "done", now, this.paidSet(ev, inside, ev.radius * 1.5));
    if (alive === 0 && ev.wave < R.waves) {
      // The last wave is down (or none yet): the next after a short breath.
      if (ev.wave > 0 && ev.progress !== ev.wave) {
        ev.progress = ev.wave;
        ev.waveAt = now + ms(R.waveGapS);
        this.broadcast(ev);
        return;
      }
      if (now < ev.waveAt) return;
      const waves = WORLD_EVENT_BODIES[this.body]!.waves;
      const count = Math.min(R.cap, R.base + R.perPlayer * Math.max(1, inside.length));
      const kind = waves[ev.wave % waves.length]!;
      const phase = ev.wave * 1.7;
      for (let i = 0; i < count; i++) {
        const a = phase + (i / count) * Math.PI * 2;
        this.raise(ev, kind, ev.level, this.around(ev.pos, Math.cos(a) * (ev.radius + 4), Math.sin(a) * (ev.radius + 4)), now, ev.radius);
      }
      ev.wave++;
      this.broadcast(ev);
    }
  }

  private stepHerd(ev: LiveEvent, now: number) {
    const R = WORLD_EVENT_RULES.herd;
    const npcs = npcSystemOf(this.room);
    if (!npcs) return this.finish(ev, "gone", now, []);
    const herd = ev.herd.map((id) => npcs.npcs.get(id)).filter((n): n is Npc => !!n && !n.dead);
    if (herd.length !== ev.progress) {
      ev.progress = herd.length;
      this.broadcast(ev);
    }
    if (herd.length < R.keep) return this.finish(ev, "failed", now, []);
    // The herd's leader point walks from → to on the clock; the herd and the wolves follow it.
    const total = Math.max(1, ev.endsAt - ev.startedAt);
    const t = Math.min(1, (now - ev.startedAt) / total);
    const lead = this.room.snapToGround(this.lerpDir(ev.from!, ev.to!, t));
    // Against the position last broadcast: each step is well under 2 m, so comparing with the
    // previous step never moved the marker.
    const moved = dist(lead, ev.sentPos ?? ev.pos) > 2;
    ev.pos = lead;
    if (moved) this.broadcast(ev);
    const up = unit(lead);
    herd.forEach((n, i) => {
      const row = Math.floor(i / 3), col = (i % 3) - 1;
      this.follow(npcs, n, this.around(lead, col * 3, -row * 3 - 2), up, now);
    });
    // Wolves stalk 14 m behind unless they are busy with someone.
    let wolves = 0;
    let k = 0;
    for (const id of ev.npcs) {
      const n = npcs.npcs.get(id);
      if (!n || n.dead) continue;
      wolves++;
      if (!n.target) this.follow(npcs, n, this.around(lead, (k++ - 1) * 4, -14), up, now);
    }
    if (wolves > 0 && now >= ev.nextBiteAt) {
      ev.nextBiteAt = now + ms(R.biteS);
      const wolf = [...ev.npcs].map((id) => npcs.npcs.get(id)).find((n) => n && !n.dead);
      const prey = herd[herd.length - 1];
      if (wolf && prey) npcs.predatorKill(prey, wolf);
    } else if (!wolves) ev.nextBiteAt = now + ms(R.biteS);
    if (t >= 1) {
      const near = this.playersWithin(ev.pos, R.radius);
      return this.finish(ev, "done", now, this.paidSet(ev, near, R.radius * 2));
    }
    if (now >= ev.stopAt) this.finish(ev, "failed", now, []);
  }

  private raiseHerd(ev: LiveEvent, now: number) {
    const R = WORLD_EVENT_RULES.herd;
    for (let i = 0; i < R.size; i++) {
      const row = Math.floor(i / 3), col = (i % 3) - 1;
      const n = this.raise(ev, "woolback", Math.max(1, ev.level - 2), this.around(ev.pos, col * 3, -row * 3 - 2), now, 3, false);
      if (n) ev.herd.push(n.id);
    }
    for (let i = 0; i < R.wolves; i++) this.raise(ev, "dusk_wolf", ev.level, this.around(ev.pos, (i - 1) * 4, -16), now, 4);
    ev.progress = ev.herd.length;
  }

  /** Walk `n` towards `at` when it isn't fighting or fleeing (brain.ts WANDER). */
  private follow(npcs: NonNullable<ReturnType<typeof npcSystemOf>>, n: Npc, at: V3, _up: V3, now: number) {
    n.home = at;
    n.anchor = at;
    if (n.mode !== MODE.IDLE && n.mode !== MODE.WANDER && n.mode !== MODE.RETURN) return;
    if (dist(n.pos, at) < 1.5) return;
    n.goal = at;
    if (n.mode !== MODE.WANDER) npcs.setMode(n, MODE.WANDER, now);
  }

  private lerpDir(a: V3, b: V3, t: number): V3 {
    const ua = unit(a), ub = unit(b);
    const d = unit([ua[0] + (ub[0] - ua[0]) * t, ua[1] + (ub[1] - ua[1]) * t, ua[2] + (ub[2] - ua[2]) * t]);
    const R = this.room.bodyDef.radius;
    return [d[0] * R, d[1] * R, d[2] * R];
  }

  // ------------------------------------------------------------------------------ helpers

  private around(p: V3, east: number, north: number): V3 {
    const R = this.room.bodyDef.radius;
    const d = offsetDir(unit(p), east, north, R);
    return this.room.snapToGround([d[0] * R, d[1] * R, d[2] * R]);
  }

  private raise(ev: LiveEvent, kind: string, level: number, at: V3, now: number, roam: number, mine = true): Npc | null {
    const npcs = npcSystemOf(this.room);
    const idx = NPC_INDEX.get(kind);
    if (!npcs || idx === undefined || !NPC_DEFS[idx]) return null;
    const ttlMs = Math.max(ms(WORLD_EVENT_RULES.skyfall.maxS), ms(WORLD_EVENT_RULES.surge.limitS), ms(WORLD_EVENT_RULES.herd.maxS)) + 60_000;
    const n = npcs.createNpc(idx, level, at, now, { roam, spawned: { reason: "event", key: ev.id, userId: "" }, ttlMs });
    if (mine) ev.npcs.add(n.id);
    return n;
  }

  private alive(ev: LiveEvent): number {
    const npcs = npcSystemOf(this.room);
    let k = 0;
    if (npcs) for (const id of ev.npcs) {
      const n = npcs.npcs.get(id);
      if (n && !n.dead) k++;
    }
    return k;
  }

  /** Players who can take part: in the room, alive, not lingering. */
  private present(): PlayerActor[] {
    const out: PlayerActor[] = [];
    for (const a of this.room.actors.values()) if (!a.dead && !(a.state.flags & PF.LINGER)) out.push(a);
    return out;
  }

  private playersWithin(p: V3, r: number): PlayerActor[] {
    return this.present().filter((a) => dist(actorPos(a), p) <= r);
  }

  /** Who a success pays: everyone in `near`, and helpers (they hurt its creatures) still within `helperR`. */
  private paidSet(ev: LiveEvent, near: PlayerActor[], helperR: number): PlayerActor[] {
    const out = new Set(near);
    for (const sid of ev.helpers) {
      const a = this.room.actors.get(sid);
      if (a && !a.dead && !(a.state.flags & PF.LINGER) && dist(actorPos(a), ev.pos) <= helperR) out.add(a);
    }
    return [...out];
  }

  private finish(ev: LiveEvent, state: "done" | "failed" | "gone", now: number, pay: PlayerActor[]) {
    ev.state = state;
    ev.dropAt = now + ms(WORLD_EVENT_RULES.lingerS);
    this.dissolveAll(ev, now);
    const shares = state === "done" ? pay.filter((a) => !a.identity.loadtest) : [];
    // Everyone hears the end; each share follows on its own once it has committed (payShare).
    this.broadcast(ev);
    for (const a of shares) this.payShare(ev, a, now);
    const word = state === "done" ? `${ev.name} is over: ${shares.length} shared it` : state === "failed" ? `${ev.name} failed` : `${ev.name} passed with nobody there`;
    this.room.broadcast("toast", { text: word, kind: state === "done" ? "info" : "warn" });
    emitGameEvent(this.room, { type: "worldEvent", eventId: ev.id, kind: ev.kind, state, pos: ev.pos, playerIds: shares.map((a) => a.id) });
    const [lo, hi] = WORLD_EVENT_RULES.gapS;
    this.nextAt = now + ms(lo + this.rng() * (hi - lo));
  }

  /**
   * One player's share, through the NPC system's payout queue (npc/payouts.ts): one transaction per
   * share, a few at most per tick, retried with backoff when the save fails, keyed by event and
   * account so it never pays twice. It pays only the life that earned it, still in the room; the
   * share's `worldEvent` and toast go out after it commits.
   */
  private payShare(ev: LiveEvent, a: PlayerActor, now: number) {
    const xp = worldEventXp(ev.kind, ev.level);
    const coins = worldEventCoins(ev.kind, ev.level);
    const msg: WorldEventMsg = { ...this.msg(ev), xp, coins };
    const npcs = npcSystemOf(this.room);
    const who = recipientOf(a);
    const commit = () => {
      const p = npcs ? stillEligible(npcs.world, who) : this.room.actors.get(who.sid) ?? null;
      if (!p || p.dead || p.char.lifeStartedAt !== who.life) return () => {}; // left, died or reborn: forfeited
      let show = (): void => {};
      this.room.persist([p], () => {
        show = this.room.addXp(p, xp);
        p.char.coins += coins;
        this.room.saveActor(p);
      });
      return () => {
        show();
        p.youDirty = true;
        p.client.send("worldEvent", msg);
        p.client.send("toast", { text: `${ev.name} · your share: +${xp} XP · +${coins} ◎`, kind: "xp" });
      };
    };
    const key = `event:${this.room.roomId}:${ev.id}:${who.userId}`;
    if (npcs) return npcs.payouts.queue(key, `world event ${ev.id} share for ${who.userId}`, commit, now);
    try {
      commit()(); // no NPC system (no event can run without one): one try
    } catch {
      // a failed save pays nothing
    }
  }

  private dissolveAll(ev: LiveEvent, now: number) {
    const npcs = npcSystemOf(this.room);
    if (!npcs) return;
    for (const id of [...ev.npcs, ...ev.herd]) {
      const n = npcs.npcs.get(id);
      if (n && !n.dead) npcs.dissolve(n, now);
    }
  }

  msg(ev: LiveEvent): WorldEventMsg {
    const r = (v: V3): [number, number, number] => [Math.round(v[0] * 10) / 10, Math.round(v[1] * 10) / 10, Math.round(v[2] * 10) / 10];
    return {
      id: ev.id, kind: ev.kind, name: ev.name, blurb: ev.blurb, state: ev.state, pos: r(ev.pos), radius: ev.radius, level: ev.level, near: ev.near,
      endsAt: ev.endsAt, progress: ev.progress, goal: ev.goal,
      ...(ev.kind === "surge" ? { inside: ev.inside } : {}),
      ...(ev.from ? { from: r(ev.from) } : {}),
      ...(ev.to ? { to: r(ev.to) } : {}),
    };
  }

  private broadcast(ev: LiveEvent) {
    ev.sentPos = ev.pos;
    this.room.broadcast("worldEvent", this.msg(ev));
  }

  /**
   * Every event still on (and those just finished, for their marker's last seconds) as one snapshot
   * that replaces the client's set: on join, on `worldEventSync` (the browser's handlers come after
   * the join) and on reconnect (an event that ended meanwhile goes).
   */
  syncTo(sessionId: string) {
    const a = this.room.actors.get(sessionId);
    a?.client.send("worldEvents", { events: [...this.events.values()].map((ev) => this.msg(ev)) });
  }

  onPlayerJoin(sessionId: string) {
    this.syncTo(sessionId);
  }

  onPlayerReconnect(a: PlayerActor) {
    this.syncTo(a.id);
  }

  onAdmin(a: PlayerActor, cmd: string, args: Record<string, unknown>): boolean {
    if (cmd !== "worldEvent") return false;
    const now = Date.now();
    if (args.end === true) {
      for (const ev of this.events.values()) if (!ev.dropAt) this.finish(ev, "gone", now, []);
      return true;
    }
    const kind = typeof args.start === "string" ? (args.start as WorldEventKind) : worldEventKinds(this.body)[0];
    for (const ev of this.events.values()) if (!ev.dropAt) this.finish(ev, "gone", now, []);
    const ev = kind ? this.start(kind, now) : null;
    a.client.send("toast", { text: ev ? `World event ${ev.id}: ${ev.name} (${ev.kind}) at level ${ev.level}` : "No world event here", kind: "info" });
    return true;
  }

  dispose() {
    const now = Date.now();
    for (const ev of this.events.values()) this.dissolveAll(ev, now);
    this.events.clear();
    this.off();
  }
}

const byRoom = new WeakMap<BodyRoom, WorldEventSystem>();

export function worldEventsOf(room: BodyRoom): WorldEventSystem | undefined {
  return byRoom.get(room);
}

/** SYSTEM_FACTORIES entry: bodies with a WORLD_EVENT_BODIES row only. */
export function createWorldEventSystem(room: BodyRoom): RoomSystem | null {
  if (!worldEventKinds(room.bodyDef.id).length || !room.terrain) return null;
  const sys = new WorldEventSystem(room);
  byRoom.set(room, sys);
  return sys;
}
