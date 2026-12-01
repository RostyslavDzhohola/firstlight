// World events on screen (lane worlds, 2026-11-23): what the server's `worldEvent` messages become.
// A banner and a feed line when one starts, a compass marker and a map star while it runs, a strip
// under the compass with how it is going, and in the world: an orange ring on the ground (the cache's
// landing spot, the surge's ring, the herd), a tall beam over it seen from afar, and for a skyfall
// the falling cache with its trail. The words are game/worldEvents.ts; the markers draw with the
// trial markers' materials (world/TrialMarkers.ts trialMarkerKit), so nothing new to compile.

import "../ui/trial.css";
import * as THREE from "three/webgpu";
import { worldEventKinds } from "@firstlight/shared/content/worldEvents";
import type { WorldEventMsg } from "@firstlight/shared/net/protocol";
import { compassGuides, type CompassMarker } from "../social/compass.ts";
import { el } from "../ui/dom.ts";
import { mapGuides, type MapGuide } from "../ui/mapMarkers.ts";
import { trialMarkerKit } from "../world/TrialMarkers.ts";
import type { Game } from "./Game.ts";
import type { ClientSystem } from "./systems.ts";
import { EVENT_COLOUR, feedLine, isOver, paidMoment, startMoment, statusLine, WorldEventBook, type BookChange } from "./worldEvents.ts";

const MAX = 4;
const BEAM_H = 90;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _up = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _q2 = new THREE.Quaternion();
const _spin = new THREE.Quaternion();
const LAY_FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
const RING = new THREE.Color(EVENT_COLOUR).multiplyScalar(2.2);
const RING_DONE = new THREE.Color(0.5, 1.6, 0.8);
const RING_OFF = new THREE.Color(0.5, 0.5, 0.55);
const BEAM = new THREE.Color(EVENT_COLOUR).multiplyScalar(0.9);
const TRAIL = new THREE.Color(1.6, 0.9, 0.4);
const HIDE = new THREE.Matrix4().makeScale(0, 0, 0);

class WorldEventClient implements ClientSystem {
  private readonly game: Game;
  private readonly book = new WorldEventBook();
  private readonly offs: (() => void)[] = [];
  private readonly rings: THREE.InstancedMesh;
  private readonly beams: THREE.InstancedMesh;
  private readonly cache: THREE.InstancedMesh;
  private readonly trail: THREE.InstancedMesh;
  private readonly strip: HTMLElement;
  private readonly title: HTMLElement;
  private readonly line: HTMLElement;
  private stripKey = "";
  private readonly compass = (): CompassMarker[] =>
    this.book.active().map((m) => ({ key: `event:${m.id}`, label: m.name, colour: EVENT_COLOUR, pos: m.pos, kind: "guide" as const }));
  private readonly map = (): MapGuide[] =>
    this.book.active().map((m) => {
      const l = Math.hypot(...m.pos) || 1;
      return { id: `event:${m.id}`, dir: [m.pos[0] / l, m.pos[1] / l, m.pos[2] / l], label: `⚑ ${m.name} · Lv ${m.level}`, colour: EVENT_COLOUR };
    });

  constructor(game: Game) {
    this.game = game;
    const kit = trialMarkerKit();
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
      const m = new THREE.InstancedMesh(geo, mat, MAX);
      m.name = name;
      m.frustumCulled = false;
      m.count = 0;
      for (let i = 0; i < MAX; i++) {
        m.setMatrixAt(i, HIDE);
        m.setColorAt(i, RING);
      }
      game.ctx.scene.add(m);
      return m;
    };
    this.rings = mk(kit.geos.flat, kit.solid, "worldEventRings");
    this.beams = mk(kit.geos.column, kit.soft, "worldEventBeams");
    this.cache = mk(kit.geos.shard, kit.solid, "worldEventCache");
    this.trail = mk(kit.geos.column, kit.soft, "worldEventTrail");
    const top = game.hud.root.querySelector<HTMLElement>(".fl-hud__top") ?? game.hud.root;
    this.strip = el("section", "fl-trial fl-holo fl-corners fl-event", top);
    this.strip.dataset.e2e = "event-hud";
    this.strip.hidden = true;
    const text = el("div", "fl-trial__text", this.strip);
    this.title = el("span", "fl-trial__title", text);
    this.line = el("span", "fl-trial__progress", text);
    compassGuides.add(this.compass);
    mapGuides.add(this.map);
    const room = game.net.room;
    if (room) {
      for (const off of [
        room.onMessage("worldEvent", (m: WorldEventMsg) => this.onEvent(m, this.book.apply(m, performance.now()))),
        room.onMessage("worldEvents", (m: { events: WorldEventMsg[] }) => {
          for (const { msg, change } of this.book.replace(m.events ?? [], performance.now())) this.onEvent(msg, change);
        }),
      ] as unknown[]) if (typeof off === "function") this.offs.push(off as () => void);
      // The join's snapshot went out before these handlers existed: ask for it now (as supportSync does).
      room.send("worldEventSync", {});
    }
  }

  private onEvent(m: WorldEventMsg, ch: BookChange) {
    const now = performance.now();
    const moments = this.game.hud.moments;
    if (ch.started) {
      moments.push(startMoment(m));
      moments.feed("info", [feedLine(m)], now);
    }
    if (ch.ended) moments.feed("info", [feedLine(m)], now);
    if (ch.paid) moments.push(paidMoment(m));
    window.dispatchEvent(new CustomEvent("fl:worldEvent", { detail: m }));
  }

  /** Nothing drawn and no strip: the frame has nothing to do until an event arrives. */
  private idle = false;

  update(_dt: number, now: number) {
    const g = this.game;
    this.book.prune(now);
    if (this.book.events.size === 0) {
      if (this.idle) return;
      this.idle = true; // one pass to clear the markers and the strip, then nothing per frame
    } else this.idle = false;
    const serverNow = Date.now() + g.net.serverOffset;
    let falling = 0;
    let i = 0;
    for (const { msg: m } of this.book.events.values()) {
      if (i >= MAX) break;
      _p.set(m.pos[0], m.pos[1], m.pos[2]);
      _up.copy(_p).normalize();
      _q.setFromUnitVectors(_y, _up);
      // The ground ring: the event's radius (a skyfall's cache spot is small: show 1.5×).
      const r = m.kind === "skyfall" ? Math.max(4, m.radius * 1.5) : m.radius;
      const pulse = 1 + Math.sin(now / 260) * 0.03;
      _m.compose(_a.copy(_p).addScaledVector(_up, 0.25), _q2.copy(_q).multiply(LAY_FLAT), _s.set(r * pulse, r * pulse, 40));
      this.rings.setMatrixAt(i, _m);
      this.rings.setColorAt(i, m.state === "done" ? RING_DONE : isOver(m) ? RING_OFF : RING);
      // The beam over it (7 m column scaled up): seen from across the land.
      if (isOver(m)) this.beams.setMatrixAt(i, HIDE);
      else {
        _m.compose(_a.copy(_p).addScaledVector(_up, BEAM_H / 2), _q, _s.set(3.2, BEAM_H / 7, 3.2));
        this.beams.setMatrixAt(i, _m);
      }
      this.beams.setColorAt(i, BEAM);
      // A falling cache and its trail, from `from` to the spot on the server's clock.
      if (m.kind === "skyfall" && m.state === "falling" && m.from) {
        const total = 20_000;
        const t = Math.max(0, Math.min(1, 1 - (m.endsAt - serverNow) / total));
        _a.set(m.from[0], m.from[1], m.from[2]);
        _b.copy(_a).lerp(_p, t * t); // speeding up as it falls
        _m.compose(_b, _q2.copy(_q).multiply(_spin.setFromAxisAngle(_y, now / 200)), _s.set(5, 5, 5));
        this.cache.setMatrixAt(falling, _m);
        this.cache.setColorAt(falling, TRAIL);
        // Trail: a long column from 120 m behind the cache to it.
        const dir = _dir.copy(_a).sub(_b);
        const len = Math.min(dir.length(), 160);
        dir.normalize();
        _mid.copy(_b).addScaledVector(dir, len / 2);
        _m.compose(_mid, _q2.setFromUnitVectors(_y, dir), _s.set(4, len / 7, 4));
        this.trail.setMatrixAt(falling, _m);
        this.trail.setColorAt(falling, TRAIL);
        falling++;
      }
      i++;
    }
    this.rings.count = i;
    this.beams.count = i;
    this.cache.count = falling;
    this.trail.count = falling;
    for (const m of [this.rings, this.beams, this.cache, this.trail]) {
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
    // The strip: the nearest live event.
    const me = g.player.pos;
    let best: WorldEventMsg | null = null;
    let bestD = Infinity;
    for (const m of this.book.active()) {
      const d = Math.hypot(m.pos[0] - me.x, m.pos[1] - me.y, m.pos[2] - me.z);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    const text = best ? statusLine(best, serverNow, bestD) : "";
    const key = best ? `${best.id}|${text}` : "";
    if (key === this.stripKey) return;
    this.stripKey = key;
    this.strip.hidden = !best;
    if (!best) return;
    this.title.textContent = `World event · Lv ${best.level}`;
    this.line.textContent = text;
  }

  dispose() {
    for (const off of this.offs) off();
    compassGuides.delete(this.compass);
    mapGuides.delete(this.map);
    for (const m of [this.rings, this.beams, this.cache, this.trail]) {
      m.removeFromParent();
      m.dispose();
    }
    this.strip.remove();
  }
}

/** CLIENT_SYSTEMS entry: online only (the server runs the events). */
export function createWorldEventClient(game: Game): ClientSystem | null {
  // Only where the server runs world events (server worldEvents.ts createWorldEventSystem): Portus has none.
  return game.net.room && worldEventKinds(game.bodyId).length ? new WorldEventClient(game) : null;
}
