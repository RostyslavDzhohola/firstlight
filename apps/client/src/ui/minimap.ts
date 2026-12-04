// HUD minimap (top right, above the mission tracker): one canvas drawn each frame. The ground is a
// north-up tile the map atlas worker renders around you (asked for again by minimapTile.ts: after a
// short walk, when more of the atlas is baked, a while after the fog lifts somewhere), drawn with one
// transformed drawImage; on top go pads, portals, the mission guide, boss lairs you have seen, mission
// targets, nearby NPCs (hostile red, wildlife neutral), party members, your waypoint (pinned to the
// rim when far) and your arrow. It turns with the camera or stays north-up (settings). Its size
// comes from minimapLayout.ts, checked twice a second against the tutorial panel, the player card,
// the hotbar and the save card: no layout reads in the frame.

import { BODIES, padDirs } from "@firstlight/shared";
import { NF, NPC_DEFS } from "@firstlight/shared/content/npcs";
import type { Game } from "../game/Game.ts";
import { headingOf, surfaceDistance, type V3 } from "../social/compassMath.ts";
import { PARTY_COLOURS } from "../social/compass.ts";
import { partyState } from "../social/store.ts";
import { el } from "./dom.ts";
import { closeImage, mapAtlas, retryMs, type ViewImage } from "./mapAtlas.ts";
import { mapFog } from "./mapFog.ts";
import { currentMapGuides, missionTargets, staticMarkers, type MapMarker } from "./mapMarkers.ts";
import { guideTargets } from "../game/onboardingTargets.ts";
import { mapView, project, screenAngle, type MapView, type Projected } from "./mapView.ts";
import { minimapRange, minimapSize, preferredMinimapSize } from "./minimapLayout.ts";
import { TILE_OVER, tileWanted, type TileState } from "./minimapTile.ts";
import { lairIcon, padIcon, personIcon, portalIcon } from "./mapChart.ts";
import { CHART_CSS } from "./mapChartStyle.ts";
import { arrow, drawMissionStars, drawPartyMarkers, drawWaypointMarker, minimapPlace } from "./minimapMarkers.ts";
import { uiSettings } from "./uiSettings.ts";
import { WAYPOINT_COLOUR, waypoints } from "./waypoint.ts";

const MIN_SIZE = 110;
const TILE_PX = 384;
const HOSTILE = "#ff4f5e";
const WILD = "#f2e6c8";
const DEG = Math.PI / 180;

const unit = (x: number, y: number, z: number): V3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};

export class Minimap {
  readonly root = el("div", "fl-minimap");
  private readonly canvas = el("canvas", "", this.root) as HTMLCanvasElement;
  private readonly ctx = this.canvas.getContext("2d")!;
  private readonly markers: MapMarker[];
  private readonly radius: number;
  private size = 0;
  private dpr = 1;
  private tile: ViewImage | null = null;
  /** The fog revision the shown tile was drawn with, the one asked for, and the newest. */
  private readonly ts: TileState = { tileFog: -1, fogRev: 0, pending: null, askedAt: -Infinity, retryAt: 0, fails: 0 };
  private disposed = false;
  private layoutAt = 0;
  private targetsFor: unknown = null;
  private targets: { dir: V3 }[] = [];
  private readonly p: Projected = { x: 0, y: 0, z: 0 };
  private readonly offs: (() => void)[] = [];
  /** Draw cost (ms): exponential average and worst since the last read. */
  readonly stats = { avgMs: 0, maxMs: 0, frames: 0 };

  constructor(private readonly game: Game, slot: HTMLElement) {
    this.root.dataset.e2e = "minimap";
    this.root.setAttribute("aria-hidden", "true");
    slot.appendChild(this.root);
    this.radius = BODIES[game.bodyId].radius;
    this.markers = staticMarkers(game.bodyId, game.planet.terrain).filter((m) => m.kind === "pad" || m.kind === "portal" || m.kind === "guide" || m.kind === "lair" || m.kind === "shop");
    this.offs.push(mapAtlas.onFog((body) => {
      if (body === this.game.bodyId) this.ts.fogRev++;
    }));
    this.offs.push(uiSettings.onChange(() => this.layout(true)));
    this.layout(true);
  }

  /** Re-check the size against the HUD (twice a second, or now). */
  private layout(force = false) {
    const now = performance.now();
    if (!force && now - this.layoutAt < 500) return;
    this.layoutAt = now;
    const on = uiSettings.get().minimap;
    let size = 0;
    if (on) {
      const col = this.root.parentElement?.parentElement?.getBoundingClientRect();
      const rect = (sel: string) => {
        const e = document.querySelector(sel);
        if (!e || (e as HTMLElement).hidden) return null;
        const r = e.getBoundingClientRect();
        return r.width > 0 && r.height > 0 ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
      };
      const avoid = [rect(".fl-onb__widget"), rect(".fl-me"), rect(".fl-hotbar-wrap"), rect(".fl-savecard, [data-e2e=\"save-card\"]")];
      size = col ? minimapSize({ right: col.right, top: col.top }, preferredMinimapSize(innerWidth), MIN_SIZE, avoid, innerWidth, innerHeight) : 0;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (size === this.size && dpr === this.dpr) return;
    this.size = size;
    this.dpr = dpr;
    this.root.hidden = size === 0;
    if (!size) return;
    this.root.style.width = this.root.style.height = `${size}px`;
    this.canvas.width = this.canvas.height = Math.round(size * dpr);
  }

  update() {
    this.layout();
    if (!this.size || this.game.photo?.active) return;
    const t0 = performance.now();
    this.draw();
    const ms = performance.now() - t0;
    const s = this.stats;
    s.avgMs = s.frames ? s.avgMs * 0.95 + ms * 0.05 : ms;
    s.maxMs = Math.max(s.maxMs, ms);
    s.frames++;
  }

  private draw() {
    const g = this.game;
    const body = g.bodyId;
    const R = this.radius;
    const S = this.size;
    const half = S / 2;
    const rim = half - 3;
    const range = minimapRange(body);
    const pos = g.player.pos;
    const me = unit(pos.x, pos.y, pos.z);
    const f = g.player.camForward;
    const heading = headingOf([pos.x, pos.y, pos.z], [f.x, f.y, f.z]);
    const rotate = uiSettings.get().minimapRotate;
    const v = mapView(me, rotate ? heading : 0, (rim / range) * R, S, S);
    this.maybeRequestTile(me, range);

    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, rim, 0, Math.PI * 2);
    ctx.fillStyle = "#cfc6ac"; // paper until the ground is charted
    ctx.fill();
    ctx.clip();
    const tile = this.tile;
    if (tile && tile.body === body) this.drawTile(v, tile, R);

    // Static markers in range; a boss lair only once you have seen its ground, as on the map (D-map-6).
    for (const m of this.markers) {
      if (m.kind === "lair" && !mapFog.seen(body, m.dir)) continue;
      const at = minimapPlace(v, me, m.dir, R, range * 1.1, rim + 6, false);
      if (at) this.marker(m, at.x, at.y);
    }
    // Active mission targets (recomputed when the `you` state changes).
    if (g.hud.you !== this.targetsFor) {
      this.targetsFor = g.hud.you;
      this.targets = missionTargets(body, g.hud.you?.missions ?? [], g.planet.terrain);
    }
    drawMissionStars(ctx, v, me, [...this.targets, ...guideTargets.current(), ...currentMapGuides()], R, range, rim);
    this.drawNpcs(v, half, rim);
    drawPartyMarkers(ctx, v, me, this.partyMembers(), R, range, rim);
    ctx.restore();

    // Waypoint: on the map, or pinned to the rim pointing at it.
    const wp = waypoints.get(body);
    if (wp) drawWaypointMarker(ctx, v, me, wp, R, range, rim, WAYPOINT_COLOUR);

    // You: an arrow along your facing, relative to the view's up.
    const fc = g.player.facing;
    arrow(ctx, half, half, screenAngle(v, [fc.x, fc.y, fc.z]), 7);

    // Rim and north.
    ctx.beginPath();
    ctx.arc(half, half, rim, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255, 226, 170, .8)";
    ctx.stroke();
    const na = -v.rot * DEG;
    const nx = half + Math.sin(na) * (rim - 1), ny = half - Math.cos(na) * (rim - 1);
    ctx.beginPath();
    ctx.arc(nx, ny, 7.5, 0, Math.PI * 2);
    ctx.fillStyle = CHART_CSS.paper;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = CHART_CSS.ink;
    ctx.stroke();
    ctx.font = "700 10px ui-sans-serif, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = CHART_CSS.ink;
    ctx.fillText("N", nx, ny + 0.5);
  }

  /** Draw the north-up tile under the current view: one translate-rotate-scale drawImage. */
  private drawTile(v: MapView, tile: ViewImage, R: number) {
    const tv = tile.req;
    const c = project(v, tv.c, this.p);
    const cx = c.x, cy = c.y;
    // The tile's north (at its centre) on this view: north = up on the tile.
    const tileView = mapView(tv.c, 0, tv.ppr, tv.w, tv.h);
    const step = 4 / R;
    const nd: V3 = unit(tv.c[0] + tileView.n[0] * step, tv.c[1] + tileView.n[1] * step, tv.c[2] + tileView.n[2] * step);
    const n = project(v, nd, this.p);
    const ang = Math.atan2(n.x - cx, -(n.y - cy));
    const k = v.ppr / tv.ppr;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.scale(k, k);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(tile.image, -tv.w / 2, -tv.h / 2, tv.w, tv.h);
    ctx.restore();
  }

  private maybeRequestTile(me: V3, range: number) {
    const tile = this.tile;
    const body = this.game.bodyId;
    const ts = this.ts;
    const now = performance.now();
    const ppr = TILE_PX / (2 * TILE_OVER * range) * this.radius;
    const shown = tile && tile.body === body && Math.abs(tile.req.ppr - ppr) <= 1e-6 * ppr ? { c: tile.req.c, baked: tile.baked } : null;
    if (!tileWanted(ts, shown, me, mapAtlas.baked, range, this.radius, now)) return;
    const asked = { c: me, fog: ts.fogRev };
    ts.pending = asked;
    ts.askedAt = now;
    mapAtlas.render("minimap", this, body, { c: me, rot: 0, ppr, w: TILE_PX, h: TILE_PX }, (img) => {
      if (ts.pending === asked) ts.pending = null;
      if (this.disposed) return closeImage(img?.image);
      if (!img) {
        // Not drawn (the worker is restarting, or this body's atlas isn't in hand yet): ask again after a pause.
        ts.retryAt = performance.now() + retryMs(ts.fails++);
        return;
      }
      ts.fails = 0;
      const old = this.tile;
      this.tile = img;
      ts.tileFog = asked.fog; // fog lifted since this was asked for still counts as newer
      if (old && old.image !== img.image) closeImage(old.image);
    });
  }

  /** The map's own markers (ui/mapChart.ts), smaller. */
  private marker(m: MapMarker, x: number, y: number) {
    const ctx = this.ctx;
    switch (m.kind) {
      case "pad":
        padIcon(ctx, x, y, m.pad === 0 ? "home" : (this.game.hud.you?.pads ?? []).includes(m.pad!) ? "known" : "new", false, 5.5);
        break;
      case "portal":
        portalIcon(ctx, x, y, 5);
        break;
      case "guide":
      case "shop":
        personIcon(ctx, x, y, m.kind === "guide" ? "!" : "coin", 5);
        break;
      case "lair":
        lairIcon(ctx, x, y, 6.5);
        break;
    }
  }

  private drawNpcs(v: MapView, half: number, rim: number) {
    const state = this.game.net.room?.state as { npcs?: Map<string, { x: number; y: number; z: number; kind: number; flags: number }> } | undefined;
    if (!state?.npcs) return;
    const ctx = this.ctx;
    const hostile = new Path2D(), wild = new Path2D(), boss = new Path2D();
    let any = false;
    state.npcs.forEach((n) => {
      if (n.flags & NF.DEAD) return;
      const def = NPC_DEFS[n.kind];
      if (!def) return;
      const s = project(v, unit(n.x, n.y, n.z), this.p);
      if (s.z <= 0 || Math.hypot(s.x - half, s.y - half) > rim) return;
      any = true;
      if (def.family === "boss") {
        boss.moveTo(s.x + 5, s.y);
        boss.arc(s.x, s.y, 5, 0, Math.PI * 2);
      } else if (def.temper === "hostile" || n.flags & (NF.AGGRO | NF.ENGAGED)) {
        hostile.moveTo(s.x + 3, s.y);
        hostile.arc(s.x, s.y, 3, 0, Math.PI * 2);
      } else {
        wild.moveTo(s.x + 2.5, s.y);
        wild.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
      }
    });
    if (!any) return;
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#0b1016";
    ctx.fillStyle = WILD;
    ctx.fill(wild);
    ctx.stroke(wild);
    ctx.fillStyle = HOSTILE;
    ctx.fill(hostile);
    ctx.stroke(hostile);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#fff";
    ctx.fill(boss);
    ctx.stroke(boss);
  }

  /** Party members on this body with their slot colours (world positions). */
  private partyMembers(): { pos: readonly number[]; colour: string }[] {
    const room = this.game.net.room;
    const players = (room?.state as { players?: Map<string, { x: number; y: number; z: number; userId: string }> } | undefined)?.players;
    if (!room || !players) return [];
    const myId = players.get(room.sessionId)?.userId;
    const out: { pos: readonly number[]; colour: string }[] = [];
    partyState().members.forEach((m, i) => {
      if (m.userId === myId || !m.online || m.body !== this.game.bodyId) return;
      const here = m.roomId === room.roomId && m.sessionId ? players.get(m.sessionId) : null;
      const at = here ?? (m.x || m.y || m.z ? m : null);
      if (at) out.push({ pos: [at.x, at.y, at.z], colour: PARTY_COLOURS[i % PARTY_COLOURS.length]! });
    });
    return out;
  }

  dispose() {
    this.disposed = true;
    for (const off of this.offs) off();
    mapAtlas.release(this); // a tile still on its way is closed, not kept
    closeImage(this.tile?.image);
    this.tile = null;
    this.root.remove();
  }
}
