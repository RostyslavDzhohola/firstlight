// Map (M): a top-down map of the current body, seen from above. The ground (terrain colours, water,
// relief, and the Portus town plan) comes from the map atlas worker (ui/mapAtlas.ts); on top go the
// named places, peaks and lakes, pads (discovered or not), portals, the mission guide, boss lairs,
// mission targets, your party, your waypoint and you. Drag to pan, wheel or +/- to zoom, north-up
// or your-heading-up (ui/mapView.ts: the compass's north, so the map and the compass agree). On a
// touch screen one finger drags and two pinch (pointer events, captured by the canvas).
// Click or tap to drop a waypoint (F over a point too); right-click clears it. Clicking a discovered
// pad while standing on a pad fast-travels, as before. While closed the panel holds nothing: its
// ground image is freed and its requests to the atlas worker are let go (mapAtlas.release).

import { BODIES, safePadAt, type BodyId } from "@firstlight/shared";
import type { Game } from "../game/Game.ts";
import { headingOf, surfaceDistance, type V3 } from "../social/compassMath.ts";
import { partyState } from "../social/store.ts";
import { PARTY_COLOURS } from "../social/compass.ts";
import { Panel } from "./panels.ts";
import { el } from "./dom.ts";
import { drawGlobeRim, drawGraticule, drawLabel, drawRose, drawScaleBar, fmtDist, LABELS, lairIcon, measureLabel, padIcon, peakIcon, personIcon, placeDot, portalIcon, ROSE, siteIcon, youIcon, type LabelKind } from "./mapChart.ts";
import { CHART_CSS } from "./mapChartStyle.ts";
import { mapFog } from "./mapFog.ts";
import { layoutMapLabels, type MapLabel } from "./mapLabels.ts";
import { closeImage, mapAtlas, retryMs, type ViewImage } from "./mapAtlas.ts";
import { atlasResolution } from "./mapRaster.ts";
import { currentMapGuides, hitMarker, MAP_ZOOM as ZOOM, markerShown, missionTargets, staticMarkers, type MapMarker } from "./mapMarkers.ts";
import { guideTargets } from "../game/onboardingTargets.ts";
import { mapView, metresPerPixel, placeUnder, pointerToCanvas, project, resizeView, screenAngle, unproject, zoomView, type MapView, type Projected } from "./mapView.ts";
import { diamond, star } from "./minimapMarkers.ts";
import { regionCells, REGION_KINDS } from "@firstlight/shared/planet/regions";
import { wildSitePlacements } from "@firstlight/shared/planet/wildSites";
import { uiSettings } from "./uiSettings.ts";
import { WAYPOINT_COLOUR, waypoints } from "./waypoint.ts";

/** Closest zoom: ground metres per screen pixel (a quarter atlas texel; the Portus town plan is finer). */
const MIN_MPP = 0.12;
const minMpp = (body: BodyId) => (body === "portus" ? MIN_MPP : Math.max(MIN_MPP, (BODIES[body].radius * Math.PI) / 2 / atlasResolution(BODIES[body].radius) / 4));
/** Ground radius (m) shown when the map opens: the walled town on Portus, the surroundings elsewhere. */
const OPEN_RANGE = { portus: 80, planet: 220 };

const unit = (x: number, y: number, z: number): V3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const areaName = (k: LabelKind) => k === "region" || k === "water" || k === "lava";

interface Hit {
  marker?: MapMarker;
  label: string;
  dir: V3;
}

export class MapPanel extends Panel {
  protected closeKeys = ["KeyM"];
  private readonly view = el("div", "fl-map__view");
  private readonly canvas = el("canvas", "", this.view) as HTMLCanvasElement;
  private readonly wpEl = el("div", "fl-map__wp", this.view);
  private readonly tip = el("div", "tip");
  private readonly turnBtn = el("button", "fl-btn fl-btn--sm fl-btn--ghost") as HTMLButtonElement;
  private readonly clearBtn = el("button", "fl-btn fl-btn--sm fl-btn--ghost") as HTMLButtonElement;
  private readonly chartedEl = el("small", "fl-map__charted");
  private charted = -1;
  private offFog: (() => void) | null = null;
  private markers: MapMarker[] | null = null;
  private v: MapView | null = null;
  private w = 900;
  private h = 600;
  private dpr = 1;
  private img: ViewImage | null = null;
  private version = 0;
  private requested = { version: -1, scale: 0 };
  private changedAt = 0;
  private drawnAt = 0;
  private dirty = true;
  /** Pointers down on the canvas (client coordinates): one drags, two pinch. */
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private drag: { id: number; x: number; y: number; start: MapView; grabbed: V3 | null; moved: boolean } | null = null;
  private pinch: { dist: number } | null = null;
  private readonly observer: ResizeObserver | null;
  private returnFocus: HTMLElement | null = null;
  private retryAt = 0;
  private fails = 0;
  private disposed = false;
  private hover: { x: number; y: number } | null = null;
  private raf = 0;
  private wpPos = "";
  private buttons = "";
  private stickyUntil = 0;
  private tipText = "";
  private readonly zoomByBody = new Map<string, number>();
  private readonly p: Projected = { x: 0, y: 0, z: 0 };

  private readonly onDown = (e: PointerEvent) => {
    if (!this.v || (e.pointerType === "mouse" && e.button !== 0)) return;
    if (e.pointerType === "mouse") this.pointers.clear(); // one mouse: a press whose release never reached us can't turn the next into a pinch
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      this.canvas.setPointerCapture(e.pointerId); // the drag goes on outside the canvas, and ends wherever the pointer lifts
    } catch {
      // a pointer that is already gone
    }
    if (this.pointers.size === 1) this.grab(e.pointerId, e.clientX, e.clientY, false);
    else if (this.pointers.size === 2) {
      // A second finger: pinch from here; whatever the first was doing is no longer a tap.
      this.drag = null;
      this.pinch = { dist: this.spread() };
    }
    this.hover = null;
    e.preventDefault();
  };
  private readonly onMove = (e: PointerEvent) => {
    if (!this.isOpen) return;
    const at = this.pointers.get(e.pointerId);
    if (at) {
      at.x = e.clientX;
      at.y = e.clientY;
    }
    const { x, y } = this.local(e);
    if (this.pinch && this.pointers.size >= 2) {
      const dist = this.spread();
      if (dist > 8 && this.pinch.dist > 8) {
        const [a, b] = [...this.pointers.values()];
        const mid = this.local({ clientX: (a!.x + b!.x) / 2, clientY: (a!.y + b!.y) / 2 });
        this.zoom(dist / this.pinch.dist, mid.x, mid.y);
      }
      this.pinch.dist = dist;
      return;
    }
    if (this.drag) {
      if (e.pointerId !== this.drag.id) return;
      if (Math.abs(e.clientX - this.drag.x) + Math.abs(e.clientY - this.drag.y) > (e.pointerType === "mouse" ? 3 : 8)) this.drag.moved = true;
      if (this.drag.moved && this.drag.grabbed) this.setView(placeUnder(this.drag.start, this.drag.grabbed, x, y));
      return;
    }
    // Hovering is a mouse's: a finger has left the screen by the time it would show.
    this.hover = e.pointerType === "mouse" && x >= 0 && y >= 0 && x <= this.w && y <= this.h ? { x, y } : null;
    this.dirty = true;
  };
  private readonly onUp = (e: PointerEvent) => {
    if (!this.pointers.delete(e.pointerId)) return;
    const d = this.drag;
    if (this.pinch) {
      this.pinch = null;
      // One finger left on the glass: it carries on as a drag, never as a tap.
      const rest = [...this.pointers.entries()][0];
      if (rest) this.grab(rest[0], rest[1].x, rest[1].y, true);
      return;
    }
    if (!d || d.id !== e.pointerId) return;
    this.drag = null;
    this.canvas.classList.remove("drag");
    if (!d.moved && e.type === "pointerup") this.click(e); // a cancelled pointer (the browser took the gesture) clicks nothing
  };
  private readonly onKeys = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement) return;
    if (e.code === "Equal" || e.code === "NumpadAdd") this.zoom(1.5);
    else if (e.code === "Minus" || e.code === "NumpadSubtract") this.zoom(1 / 1.5);
    else if (e.code === "KeyF" && this.hover) this.dropAt(this.hover.x, this.hover.y);
    else if (e.code === "KeyC") this.centre();
    else return;
    e.preventDefault();
  };

  constructor(game: Game) {
    super(game, "fl-q fl-map");
    this.box.dataset.e2e = "world-map";
    // Watching only while open (open / close): a closed panel is not kept alive by its observer.
    this.observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver((entries) => {
      const r = entries[entries.length - 1]?.contentRect;
      if (r && this.isOpen) this.fit(r.width, r.height);
    });
    this.wpEl.dataset.e2e = "map-waypoint";
    this.wpEl.setAttribute("role", "img");
    this.wpEl.setAttribute("aria-label", "Your waypoint");
    this.wpEl.hidden = true;
    this.canvas.addEventListener("pointerdown", this.onDown);
    this.canvas.addEventListener("pointermove", this.onMove);
    this.canvas.addEventListener("pointerup", this.onUp);
    this.canvas.addEventListener("pointercancel", this.onUp);
    this.canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const { x, y } = this.local(e);
      this.zoom(Math.exp(-Math.max(-300, Math.min(300, e.deltaY)) * 0.0022), x, y);
    }, { passive: false });
    this.canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      if (waypoints.get(this.game.bodyId)) {
        waypoints.clear(this.game.bodyId);
        this.say("Waypoint cleared");
        this.dirty = true;
      }
    });
    this.canvas.addEventListener("pointerleave", () => {
      this.hover = null;
      this.dirty = true;
    });
  }

  /** Start dragging with pointer `id` at client (cx, cy); `moved` when it is already past being a tap. */
  private grab(id: number, cx: number, cy: number, moved: boolean) {
    if (!this.v) return;
    const { x, y } = this.local({ clientX: cx, clientY: cy });
    this.drag = { id, x: cx, y: cy, start: this.v, grabbed: unproject(this.v, x, y), moved };
    this.canvas.classList.add("drag");
  }

  /** Distance (px) between the first two pointers down. */
  private spread(): number {
    const [a, b] = [...this.pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  open() {
    if (this.disposed) return;
    const active = document.activeElement;
    this.returnFocus = active instanceof HTMLElement && active !== document.body ? active : null;
    super.open();
    this.observer?.observe(this.view);
    const box = this.view.getBoundingClientRect(); // laid out now; the observer follows resizes
    this.fit(box.width, box.height);
    const body = this.game.bodyId;
    const R = BODIES[body].radius;
    this.markers ??= staticMarkers(body, this.game.planet.terrain);
    const p = this.game.player.pos;
    const range = body === "portus" ? OPEN_RANGE.portus : OPEN_RANGE.planet;
    const ppr = this.zoomByBody.get(body) ?? (R * Math.min(this.w, this.h)) / 2 / range;
    this.v = mapView(unit(p.x, p.y, p.z), uiSettings.get().mapPlayerUp ? this.heading() : 0, this.clampPpr(ppr), this.w, this.h);
    this.changed();
    window.addEventListener("keydown", this.onKeys);
    // New ground seen while the map is open: draw the view again without its veil there.
    this.offFog = mapAtlas.onFog((b) => {
      if (b === this.game.bodyId) this.requested.version = -1;
    });
    this.installTestHook();
    const loop = () => {
      if (!this.isOpen) return;
      this.frame();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  close(relock = true) {
    if (!this.isOpen) return;
    cancelAnimationFrame(this.raf);
    window.removeEventListener("keydown", this.onKeys);
    this.observer?.disconnect();
    this.offFog?.();
    this.offFog = null;
    // Nothing of a closed map stays: requests on their way are let go (a late image is closed, not
    // kept) and the ground image is freed. Opening again asks afresh, on this body or the next.
    mapAtlas.release(this);
    closeImage(this.img?.image);
    this.img = null;
    this.requested = { version: -1, scale: 0 };
    this.retryAt = 0;
    this.fails = 0;
    for (const id of this.pointers.keys()) {
      try {
        this.canvas.releasePointerCapture(id);
      } catch {
        // already released
      }
    }
    this.pointers.clear();
    this.pinch = null;
    this.drag = null;
    this.canvas.classList.remove("drag");
    this.hover = null;
    if (this.v) this.zoomByBody.set(this.game.bodyId, this.v.ppr);
    // Focus goes back where it was before the map opened, if the map (or nothing) holds it now.
    const held = document.activeElement;
    const back = this.returnFocus;
    this.returnFocus = null;
    super.close(relock);
    if (back?.isConnected && (!held || held === document.body || this.overlay.contains(held))) back.focus({ preventScroll: true });
  }

  /**
   * Journeys and stills only (window.__fl exists only under ?e2e): what the open map shows, and a way
   * to put a marker under the pointer. Joins the map client's `__flMap` (game/MapClient.ts).
   */
  private installTestHook() {
    const win = window as unknown as { __fl?: unknown; __flMap?: Record<string, unknown> };
    if (!win.__fl) return;
    const shownNow = (m: MapMarker) => {
      const body = this.game.bodyId, def = BODIES[body];
      return !!this.v && markerShown(m, metresPerPixel(this.v, def.radius), def.padLayout === "none", (d) => mapFog.seen(body, d));
    };
    Object.assign((win.__flMap ??= {}), {
      /** Every static marker, and whether it is on the map at this zoom and through the fog. */
      markers: () => (this.markers ?? []).map((m) => ({ id: m.id, kind: m.kind, label: m.label, shown: shownNow(m) })),
      /** Centre the open map on a marker; returns where that is in the page (client pixels), or null. */
      centreOn: (id: string) => {
        const m = (this.markers ?? []).find((k) => k.id === id);
        if (!m || !this.v || !this.isOpen) return null;
        this.setView(mapView(m.dir, this.v.rot, this.v.ppr, this.w, this.h));
        const r = this.canvas.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      },
      /** The view: its centre (a unit direction) and ground metres per pixel. */
      view: () => (this.v ? { c: [...this.v.c], mpp: metresPerPixel(this.v, BODIES[this.game.bodyId].radius) } : null),
      /** Is the ground image on screen drawn from the whole atlas for this body? */
      drawn: () => !!this.img && this.img.body === this.game.bodyId && this.img.baked === 6,
    });
  }

  /** The body is being left (QuestClient.dispose): close for good. */
  dispose() {
    this.close(false);
    this.disposed = true;
    this.observer?.disconnect();
  }

  render() {
    const b = this.box;
    b.innerHTML = "";
    const def = BODIES[this.game.bodyId];
    const head = el("div", "fl-map__head", b);
    const title = el("h2", "", head, def.name.toUpperCase());
    title.appendChild(this.chartedEl);
    this.charted = -1;
    const tools = el("div", "fl-map__tools", head);
    const btn = (text: string, title: string, fn: () => void, e = el("button", "fl-btn fl-btn--sm fl-btn--ghost") as HTMLButtonElement, name = "") => {
      e.type = "button";
      e.textContent = text;
      e.title = title;
      if (name) e.setAttribute("aria-label", name); // a glyph alone says nothing to a screen reader
      e.onclick = () => {
        fn();
        e.blur();
      };
      tools.appendChild(e);
      return e;
    };
    btn("−", "Zoom out (−)", () => this.zoom(1 / 1.5), undefined, "Zoom out");
    btn("+", "Zoom in (+)", () => this.zoom(1.5), undefined, "Zoom in");
    btn("Centre on me", "Centre on you (C)", () => this.centre());
    btn("", "Turn the map", () => this.toggleTurn(), this.turnBtn);
    btn("Clear waypoint", "Clear the waypoint (right-click the map)", () => {
      waypoints.clear(this.game.bodyId);
      this.say("Waypoint cleared");
      this.dirty = true;
    }, this.clearBtn);
    // A way out you can see and tap: on a phone the backdrop round the panel is a few pixels wide.
    const shut = btn("×", "Close the map (M)", () => this.close(), undefined, "Close the map");
    shut.classList.add("fl-map__close");
    shut.dataset.e2e = "map-close";
    this.syncButtons();

    // The view box takes its size from CSS (and may shrink to fit the panel); fit() follows it.
    b.appendChild(this.view);
    this.tip.className = "tip";
    b.appendChild(this.tip);
    this.buttons = "";
    const legend = el("div", "legend", b);
    const key = (cls: string, text: string) => `<span><i class="k ${cls}"></i>${text}</span>`;
    const hint = (text: string) => `<span class="how">${text}</span>`;
    legend.innerHTML =
      def.padLayout === "none"
        ? key("portal", "portal to a planet") + key("guide", "missions") + key("shop", "shop") + key("wp", "waypoint") + hint("click: set a waypoint · right-click: clear · drag: pan · wheel or pinch: zoom · M: close")
        : key("pad home", "outpost") + key("pad on", "discovered pad") + key("pad", "undiscovered") + key("guide", "missions") + key("lair", "boss lair") + key("star", "mission") + key("wp", "waypoint") + key("veil", "not yet seen") +
          hint("click: waypoint · right-click: clear · click a pad while on one: travel · drag · wheel or pinch · M");
  }

  /** Match the canvas and the projection to the size the view box is shown at. */
  private fit(width: number, height: number) {
    const w = Math.round(width), h = Math.round(height);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w < 40 || h < 40 || (w === this.w && h === this.h && dpr === this.dpr && this.canvas.width === Math.round(w * dpr))) return;
    this.w = w;
    this.h = h;
    this.dpr = dpr;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    if (this.v) {
      const r = resizeView(this.v, w, h);
      this.v = mapView(r.c, r.rot, this.clampPpr(r.ppr), w, h);
      this.changed();
    }
  }

  // ------------------------------------------------------------------------------------------ view

  private local(e: { clientX: number; clientY: number }): { x: number; y: number } {
    return pointerToCanvas(e.clientX, e.clientY, this.canvas.getBoundingClientRect(), this.w, this.h);
  }

  private heading(): number {
    const p = this.game.player.pos, f = this.game.player.camForward;
    return headingOf([p.x, p.y, p.z], [f.x, f.y, f.z]);
  }

  private clampPpr(ppr: number): number {
    const R = BODIES[this.game.bodyId].radius;
    const fit = 0.46 * Math.min(this.w, this.h);
    return Math.max(fit, Math.min(R / minMpp(this.game.bodyId), ppr));
  }

  private setView(v: MapView) {
    this.v = v;
    this.changed();
  }

  private changed() {
    this.version++;
    this.changedAt = performance.now();
    this.dirty = true;
  }

  private zoom(k: number, x = this.w / 2, y = this.h / 2) {
    if (!this.v) return;
    const ppr = this.clampPpr(this.v.ppr * k);
    if (Math.abs(ppr - this.v.ppr) < 1e-9) return;
    this.setView(zoomView(this.v, ppr / this.v.ppr, x, y));
  }

  private centre() {
    if (!this.v) return;
    const p = this.game.player.pos;
    this.setView(mapView(unit(p.x, p.y, p.z), this.v.rot, this.v.ppr, this.w, this.h));
  }

  private toggleTurn() {
    if (!this.v) return;
    const up = !uiSettings.get().mapPlayerUp;
    uiSettings.set({ mapPlayerUp: up });
    this.setView(mapView(this.v.c, up ? this.heading() : 0, this.v.ppr, this.w, this.h));
    this.syncButtons();
  }

  private syncButtons() {
    const share = Math.round(mapFog.share(this.game.bodyId) * 100);
    if (share !== this.charted) {
      this.charted = share;
      this.chartedEl.textContent = BODIES[this.game.bodyId].padLayout === "none" ? "" : `${share}% charted`;
    }
    const up = uiSettings.get().mapPlayerUp;
    const has = !!waypoints.get(this.game.bodyId);
    const key = `${up}|${has}|${this.turnBtn.isConnected}`;
    if (key === this.buttons) return;
    this.buttons = key;
    this.turnBtn.textContent = up ? "Heading up" : "North up";
    this.turnBtn.title = up ? "The map turns with your heading. Click for north up." : "North is up. Click to turn the map to your heading.";
    this.clearBtn.disabled = !has;
  }

  // ------------------------------------------------------------------------------------------ frame

  private frame() {
    const now = performance.now();
    const v = this.v;
    if (!v) return;
    // Terrain: half resolution while the view moves, full once it settles.
    const moving = now - this.changedAt < 180 || !!this.drag?.moved;
    const scale = moving ? 0.5 : 1;
    if ((this.requested.version !== this.version || this.requested.scale < scale) && now >= this.retryAt) {
      this.requested = { version: this.version, scale };
      const req = { c: v.c, rot: v.rot, ppr: v.ppr * scale, w: Math.round(this.w * scale), h: Math.round(this.h * scale), limb: v.ppr < 0.8 * Math.min(this.w, this.h) };
      mapAtlas.render("map", this, this.game.bodyId, req, (img) => {
        if (!this.isOpen) return closeImage(img?.image);
        if (!img) {
          // Not drawn (the worker is restarting, or the atlas isn't in hand yet): ask again after a pause.
          this.requested.version = -1;
          this.retryAt = performance.now() + retryMs(this.fails++);
          return;
        }
        this.fails = 0;
        const old = this.img;
        this.img = img;
        if (old && old.image !== img.image) closeImage(old.image);
        this.dirty = true;
        if (img.baked < 6) this.requested.version = -1; // ask again as more faces bake
      });
    }
    if (this.dirty || now - this.drawnAt > 120) {
      this.dirty = false;
      this.drawnAt = now;
      this.draw(v);
    }
  }

  private draw(v: MapView) {
    const ctx = this.canvas.getContext("2d")!;
    const W = this.w, H = this.h;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const body = this.game.bodyId;
    const def = BODIES[body];
    const R = def.radius;
    const compact = W < 520;
    const mpp = metresPerPixel(v, R);
    const globe = v.ppr < Math.hypot(W, H) / 2;
    this.drawGround(ctx, v);
    if (globe) {
      if (v.ppr < 0.8 * Math.min(W, H)) drawGraticule(ctx, v);
      drawGlobeRim(ctx, W / 2, H / 2, v.ppr);
    }

    const labels: (MapLabel & { text: string; kind: LabelKind; tint?: string })[] = [];
    const marks: { x: number; y: number; radius: number }[] = [];
    const label = (id: string, text: string, s: { x: number; y: number }, kind: LabelKind, priority: number, radius = 8, tint?: string, group?: { group: string; rank: number }) => {
      const style = LABELS[kind];
      const box = measureLabel(ctx, text, style, compact);
      labels.push({ id, text: box.text, x: s.x, y: s.y, kind, priority, width: box.width, height: box.height, ...(tint ? { tint } : {}), ...(areaName(kind) ? { area: true } : {}), ...group });
      if (!areaName(kind)) marks.push({ x: s.x, y: s.y, radius });
    };
    const visible = (s: Projected, pad = 10) => s.z > 0.05 && s.x > -pad && s.y > -pad && s.x < W + pad && s.y < H + pad;
    const you = this.game.hud.you;
    const known = new Set(you?.pads ?? []);
    const pos = this.game.player.pos;
    const here = def.padLayout === "none" ? -1 : safePadAt(def, pos.x, pos.y, pos.z);
    const seen = (d: readonly number[]) => mapFog.seen(body, d);

    // Region names, where you've been: each name once per view, on the patch of it nearest the
    // middle that has room (a region kind covers many patches; naming every one was clutter).
    if (mpp <= ZOOM.regions && mpp >= ZOOM.regionsNear) {
      const kinds = REGION_KINDS[body];
      regionCells(body).forEach((cell, i) => {
        const s = project(v, cell.dir, this.p);
        if (s.z <= 0.3 || !visible(s, 0) || !seen(cell.dir)) return;
        label(`region:${i}`, kinds[cell.kind]!.name, { x: s.x, y: s.y }, "region", 0, 8, undefined, { group: `region:${cell.kind}`, rank: Math.hypot(s.x - W / 2, s.y - H / 2) });
      });
    }

    // Hunt-area rings when they're big enough to read (on the globe, and not where it's foreshortened).
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, v.ppr, 0, Math.PI * 2);
    ctx.clip();
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(31, 26, 20, .42)";
    for (const m of this.markers ?? []) {
      if (!m.area || !seen(m.dir)) continue;
      const r = m.area / mpp;
      if (r < 24 || r > 900) continue;
      const s = project(v, m.dir, this.p);
      if (s.z <= 0.8) continue;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // What shows at this zoom and through the fog is markerShown's to say (the hover and the click ask it too).
    const hub = def.padLayout === "none";
    for (const m of this.markers ?? []) {
      const s = project(v, m.dir, { x: 0, y: 0, z: 0 });
      if (!visible(s) || !markerShown(m, mpp, hub, seen)) continue;
      switch (m.kind) {
        case "place":
        case "town":
          placeDot(ctx, s.x, s.y);
          label(m.id, m.label, s, "place", 1, 5);
          break;
        case "peak":
          peakIcon(ctx, s.x, s.y);
          label(m.id, m.label, s, "peak", 1, 9);
          break;
        case "lake":
          label(m.id, m.label, s, def.lava ? "lava" : "water", 1);
          break;
        case "lair":
          lairIcon(ctx, s.x, s.y);
          label(m.id, m.label, s, "lair", 2, 10);
          break;
        case "guide":
        case "shop":
          personIcon(ctx, s.x, s.y, m.kind === "guide" ? "!" : "coin");
          label(m.id, m.label, s, "guide", 2, 9);
          break;
        case "portal":
          portalIcon(ctx, s.x, s.y);
          label(m.id, m.label, s, "portal", 3, 10);
          break;
        case "pad": {
          const got = known.has(m.pad!);
          padIcon(ctx, s.x, s.y, m.pad === 0 ? "home" : got ? "known" : "new", m.pad === here);
          if (got || m.pad === 0 || mpp <= ZOOM.newPads) label(m.id, m.label, s, got || m.pad === 0 ? "pad" : "padNew", got || m.pad === 0 ? 3 : 1, 13);
          else marks.push({ x: s.x, y: s.y, radius: 10 });
          break;
        }
      }
    }

    // Wild sites this life has found (content/wildSites.ts): a bronze doorway with the level band.
    const found = new Set(you?.sites ?? []);
    if (found.size) {
      for (const ws of wildSitePlacements(this.game.planet.terrain)) {
        if (!found.has(ws.site.id)) continue;
        const s = project(v, ws.dir, { x: 0, y: 0, z: 0 });
        if (!visible(s)) continue;
        siteIcon(ctx, s.x, s.y);
        label(`site:${ws.site.id}`, `${ws.site.name} · Lv ${ws.site.levels[0]}–${ws.site.levels[1]}`, s, "site", 2, 10);
      }
    }

    // Active mission targets, and the tutorial's dummies during its dummy step (#31).
    for (const t of [...missionTargets(body, you?.missions ?? [], this.game.planet.terrain), ...guideTargets.current()]) {
      const s = project(v, t.dir, { x: 0, y: 0, z: 0 });
      if (!visible(s)) continue;
      star(ctx, s.x, s.y - 14, 9, CHART_CSS.star);
      if (t.label) label(`mission:${t.id}`, `★ ${t.label}`, { x: s.x, y: s.y - 14 }, "mission", 2, 10);
    }
    // Other systems' stars (world events, open races, the duel ring), in their own colours.
    for (const t of currentMapGuides()) {
      const s = project(v, t.dir, { x: 0, y: 0, z: 0 });
      if (!visible(s)) continue;
      star(ctx, s.x, s.y - 14, 9, t.colour);
      label(`guide:${t.id}`, t.label, { x: s.x, y: s.y - 14 }, "event", 3, 10, t.colour);
    }

    // Party members.
    const room = this.game.net.room;
    const players = (room?.state as { players?: Map<string, { x: number; y: number; z: number; userId: string }> } | undefined)?.players;
    if (room && players) {
      const myId = players.get(room.sessionId)?.userId;
      partyState().members.forEach((m, i) => {
        if (m.userId === myId || !m.online || m.body !== body) return;
        const here2 = m.roomId === room.roomId && m.sessionId ? players.get(m.sessionId) : null;
        const at = here2 ?? (m.x || m.y || m.z ? m : null);
        if (!at) return;
        const s = project(v, unit(at.x, at.y, at.z), { x: 0, y: 0, z: 0 });
        if (!visible(s)) return;
        const col = PARTY_COLOURS[i % PARTY_COLOURS.length]!;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.strokeStyle = CHART_CSS.ink;
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
        label(`party:${m.userId}`, m.name, s, "party", 2, 8, col);
      });
    }

    // Waypoint.
    const me = unit(pos.x, pos.y, pos.z);
    const wp = waypoints.get(body);
    let wpScreen: Projected | null = null;
    if (wp) {
      const s = project(v, wp, { x: 0, y: 0, z: 0 });
      if (visible(s, 0)) {
        wpScreen = s;
        diamond(ctx, s.x, s.y, 9, WAYPOINT_COLOUR);
        label("waypoint", `Waypoint · ${fmtDist(surfaceDistance(me, wp, R))}`, s, "waypoint", 4, 11);
      }
    }
    this.placeWaypointEl(wpScreen);

    // You.
    const sMe = project(v, me, { x: 0, y: 0, z: 0 });
    if (sMe.z > 0) marks.push({ x: sMe.x, y: sMe.y, radius: 15 });

    // The rose and the scale bar first: names keep clear of them.
    const roseAt = { x: W - ROSE.inset, y: ROSE.inset + 12 };
    const bar = drawScaleBar(ctx, 18, H - 20, mpp, compact ? 96 : 140);
    const keepOut = [bar, { left: roseAt.x - ROSE.clear, top: roseAt.y - ROSE.clear, width: 2 * ROSE.clear, height: 2 * ROSE.clear }];

    // Names: thin leaders first, then the text.
    const byId = new Map(labels.map((l) => [l.id, l]));
    const placed = layoutMapLabels(labels, W, H, marks, keepOut);
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(31, 26, 20, .55)";
    ctx.beginPath();
    for (const l of placed) {
      if (l.area) continue;
      const tx = Math.max(l.left, Math.min(l.left + l.width, l.x)), ty = Math.max(l.top, Math.min(l.top + l.height, l.y));
      if (Math.hypot(tx - l.x, ty - l.y) < 14) continue; // the name sits by its marker: no leader needed
      ctx.moveTo(l.x, l.y);
      ctx.lineTo(tx, ty);
    }
    ctx.stroke();
    // Faint names (regions, water) under the plates.
    for (const pass of [true, false]) {
      for (const l of placed) {
        const src = byId.get(l.id)!;
        if (!!l.area !== pass) continue;
        drawLabel(ctx, src.text, l.left, l.top, l.width, l.height, LABELS[src.kind], compact, src.tint);
      }
    }

    if (sMe.z > 0) {
      const f = this.game.player.facing, cf = this.game.player.camForward;
      youIcon(ctx, sMe.x, sMe.y, screenAngle(v, [f.x, f.y, f.z]), screenAngle(v, [cf.x, cf.y, cf.z]));
    }
    drawRose(ctx, roseAt.x, roseAt.y, v.rot);
    this.drawHover(ctx, v, me, R);
    this.syncButtons();
  }

  /** The ground image, carried from the view it was drawn for to this one. */
  private drawGround(ctx: CanvasRenderingContext2D, v: MapView) {
    const img = this.img;
    if (!img || img.body !== this.game.bodyId) {
      ctx.fillStyle = CHART_CSS.paper;
      ctx.beginPath();
      ctx.arc(this.w / 2, this.h / 2, Math.min(v.ppr, Math.hypot(this.w, this.h)), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = CHART_CSS.inkSoft;
      ctx.font = "600 15px \"Barlow Semi Condensed\", system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Charting the ground…", this.w / 2, this.h / 2);
      return;
    }
    const q = img.req;
    const c = project(v, q.c, { x: 0, y: 0, z: 0 });
    const iv = mapView(q.c, q.rot, q.ppr, q.w, q.h);
    const step = 0.002;
    const up = project(v, unit(q.c[0] + iv.n[0] * step, q.c[1] + iv.n[1] * step, q.c[2] + iv.n[2] * step), { x: 0, y: 0, z: 0 });
    const ang = Math.atan2(up.x - c.x, -(up.y - c.y));
    const k = v.ppr / q.ppr;
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(ang);
    ctx.scale(k, k);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img.image, -q.w / 2, -q.h / 2, q.w, q.h);
    ctx.restore();
  }

  private setTip(text: string) {
    if (text === this.tipText) return;
    this.tipText = text;
    this.tip.textContent = text;
  }

  private drawHover(ctx: CanvasRenderingContext2D, v: MapView, me: V3, R: number) {
    const h = this.hover;
    const sticky = performance.now() < this.stickyUntil;
    if (!h || this.drag?.moved) {
      if (!sticky) this.setTip("");
      return;
    }
    const hit = this.hitAt(h.x, h.y);
    const d = hit?.dir ?? unproject(v, h.x, h.y);
    if (!d) return;
    const dist = fmtDist(surfaceDistance(me, d, R));
    if (!hit) {
      ctx.strokeStyle = "rgba(255, 95, 210, .8)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(h.x - 7, h.y);
      ctx.lineTo(h.x + 7, h.y);
      ctx.moveTo(h.x, h.y - 7);
      ctx.lineTo(h.x, h.y + 7);
      ctx.stroke();
    }
    if (sticky) return;
    const m = hit?.marker;
    if (m?.kind === "pad") {
      const got = this.game.hud.you?.pads.includes(m.pad!);
      this.setTip(`${m.label} · ${dist} · ${got ? "discovered: stand on a pad and click to travel" : "undiscovered: touch it once to unlock"}`);
    } else this.setTip(hit ? `${hit.label} · ${dist} · click to set a waypoint` : `${dist} from you · click to set a waypoint`);
  }

  /** The DOM marker over the waypoint (what a player sees, for tests and screen readers). */
  private placeWaypointEl(s: Projected | null) {
    const key = s ? `${s.x.toFixed(1)},${s.y.toFixed(1)}` : "";
    if (key === this.wpPos) return;
    this.wpPos = key;
    this.wpEl.hidden = !s;
    if (s) this.wpEl.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
  }

  // ------------------------------------------------------------------------------------------ clicks

  private hitAt(x: number, y: number): Hit | null {
    const v = this.v;
    if (!v) return null;
    // Only what is drawn can be hit: a name under the veil stays unknown, and a guide or portal the
    // zoom has hidden doesn't take the click meant for the pad it stands by.
    const body = this.game.bodyId;
    const def = BODIES[body];
    const mpp = metresPerPixel(v, def.radius);
    const m = hitMarker(this.markers ?? [], (k) => project(v, k.dir, this.p), x, y, (k) => markerShown(k, mpp, def.padLayout === "none", (d) => mapFog.seen(body, d)));
    return m ? { marker: m, label: m.label, dir: m.dir } : null;
  }

  private say(text: string) {
    this.setTip(text);
    this.stickyUntil = performance.now() + 2600;
  }

  private click(ev: { clientX: number; clientY: number }) {
    const { x, y } = this.local(ev);
    const hit = this.hitAt(x, y);
    const m = hit?.marker;
    if (m?.kind === "pad") {
      const def = BODIES[this.game.bodyId];
      const p = this.game.player.pos;
      const here = safePadAt(def, p.x, p.y, p.z);
      const got = this.game.hud.you?.pads.includes(m.pad!);
      if (got && here >= 0 && here !== m.pad) {
        this.game.net.room?.send("fastTravel", { pad: m.pad });
        this.close();
        return;
      }
      this.setWaypoint(m.dir, got ? (here === m.pad ? "You're already here" : "Stand on a pad (inside its safe ring) to fast travel; waypoint set") : "Undiscovered: walk onto it once to unlock it; waypoint set");
      return;
    }
    this.dropAt(x, y, hit?.dir);
  }

  private dropAt(x: number, y: number, dir?: V3) {
    const v = this.v;
    const d = dir ?? (v ? unproject(v, x, y) : null);
    if (!d) return;
    this.setWaypoint(d);
  }

  private setWaypoint(d: V3, note?: string) {
    const body = this.game.bodyId;
    waypoints.set(body, d);
    const p = this.game.player.pos;
    const dist = fmtDist(surfaceDistance(unit(p.x, p.y, p.z), d, BODIES[body].radius));
    this.say(note ?? `Waypoint set · ${dist} · follow the pink pillar and the compass · right-click to clear`);
    this.dirty = true;
  }
}
