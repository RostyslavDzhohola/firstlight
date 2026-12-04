// Main-thread side of the map atlas worker (world/mapAtlas.worker.ts): asks for the body's bake on
// arrival and for rendered views (the map's globe, the minimap's tile). Each view channel keeps at
// most one request in flight and remembers only the newest wanted one, so a drag never queues up.
// A request belongs to an owner (the open map panel, a body's minimap): when the owner lets go
// (`release`), its callbacks are never called and a late image is closed. A worker that fails is
// replaced a few times, with the bake and the fog sent again; every waiting request then gets null,
// and the views ask again after a pause.

import type { BodyId } from "@firstlight/shared";
import type { V3 } from "../social/compassMath.ts";
import type { FogMask } from "./mapFog.ts";
import type { MapWorkerIn, MapWorkerOut } from "./mapAtlasBaker.ts";

export interface ViewRequest {
  c: V3;
  rot: number;
  ppr: number;
  w: number;
  h: number;
  limb?: boolean;
}

export interface ViewImage {
  /** Drawable result (an ImageBitmap, or a canvas where workers can't make bitmaps). */
  image: CanvasImageSource;
  req: ViewRequest;
  body: BodyId;
  /** Faces baked when it was drawn (6 = complete). */
  baked: number;
}

type Done = (img: ViewImage | null) => void;

interface Wanted {
  owner: object;
  req: ViewRequest;
  body: BodyId;
  /** Null once the owner let go: the reply is thrown away. */
  done: Done | null;
}

class Channel {
  inFlight: (Wanted & { id: number }) | null = null;
  wanted: Wanted | null = null;
}

/** What the client needs of a Worker (tests pass a fake). */
export interface AtlasWorker {
  postMessage(m: MapWorkerIn, transfer?: Transferable[]): void;
  terminate(): void;
  onmessage: ((e: { data: MapWorkerOut }) => void) | null;
  onerror: ((e: { message?: string }) => void) | null;
  onmessageerror: ((e: unknown) => void) | null;
}

/** A failed worker is replaced this many times in a row, after RESTART_MS, 2× RESTART_MS, … */
export const MAX_RESTARTS = 3;
export const RESTART_MS = 400;

/** Pause (ms) before a view asks again after `fails` empty replies in a row: 0.25 s doubling to 4 s. */
export function retryMs(fails: number): number {
  return Math.min(4000, 250 * 2 ** Math.min(fails, 4));
}

/** Free an image a view no longer draws (bitmaps hold their pixels until closed). */
export function closeImage(image: unknown) {
  if (typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) image.close();
  else (image as { close?: () => void } | null)?.close?.();
}

function spawnWorker(): AtlasWorker | null {
  if (typeof Worker === "undefined") return null;
  try {
    return new Worker(new URL("../world/mapAtlas.worker.ts", import.meta.url), { type: "module" }) as unknown as AtlasWorker;
  } catch (e) {
    console.warn("[map] atlas worker unavailable", e);
    return null;
  }
}

export class MapAtlasClient {
  private worker: AtlasWorker | null = null;
  private body: BodyId | null = null;
  private near: V3 = [0, 1, 0];
  private fogSent: { body: BodyId; mask: FogMask } | null = null;
  private seq = 0;
  private restarts = 0;
  /** Waiting to replace a failed worker (or given up): no worker is made meanwhile. */
  private down = false;
  private readonly channels = new Map<string, Channel>();
  private readonly byId = new Map<number, Channel>();
  private readonly faceListeners = new Set<(body: BodyId, baked: number) => void>();
  private readonly fogListeners = new Set<(body: BodyId) => void>();
  /** Faces of the current body baked so far (0..6). */
  baked = 0;
  /** Worker time (ms) the current body's bake has taken so far (0 when it came from the worker's cache). */
  bakeMs = 0;

  constructor(private readonly spawn: () => AtlasWorker | null = spawnWorker, private readonly later: (fn: () => void, ms: number) => void = (fn, ms) => void setTimeout(fn, ms)) {}

  /** Start (or keep) the bake for `body`; `near` is where the player stands (that face goes first). */
  bake(body: BodyId, near: V3) {
    if (this.body === body) return;
    this.body = body;
    this.near = near;
    this.baked = 0;
    this.bakeMs = 0;
    this.ensure()?.postMessage({ type: "bake", body, near });
  }

  /** What the player has seen of `body` (ui/mapFog.ts): views drawn from now on veil the rest. */
  fog(body: BodyId, mask: FogMask) {
    this.fogSent = { body, mask };
    this.postFog(this.ensure());
    for (const l of this.fogListeners) l(body);
  }

  /** Another player from here on: the worker forgets every mask (views are veiled until `fog` is sent). */
  clearFog() {
    this.fogSent = null;
    this.worker?.postMessage({ type: "clearFog" });
  }

  /** Called after a body's fog changed: views of it should be drawn again. */
  onFog(cb: (body: BodyId) => void): () => void {
    this.fogListeners.add(cb);
    return () => this.fogListeners.delete(cb);
  }

  /**
   * The newest request on `channel` wins; `done` gets the image, or null if it couldn't be drawn
   * (ask again after a pause). `owner` is whoever draws the result: see `release`.
   */
  render(channel: string, owner: object, body: BodyId, req: ViewRequest, done: Done) {
    let ch = this.channels.get(channel);
    if (!ch) this.channels.set(channel, (ch = new Channel()));
    const want: Wanted = { owner, req, body, done };
    if (ch.inFlight) ch.wanted = want;
    else this.send(ch, want);
  }

  /** `owner` closed or was disposed: none of its callbacks run from now on, and an image still on its way is closed. */
  release(owner: object) {
    for (const ch of this.channels.values()) {
      if (ch.inFlight?.owner === owner) ch.inFlight.done = null;
      if (ch.wanted?.owner === owner) ch.wanted = null;
    }
  }

  onFace(cb: (body: BodyId, baked: number) => void): () => void {
    this.faceListeners.add(cb);
    return () => this.faceListeners.delete(cb);
  }

  private postFog(w: AtlasWorker | null) {
    const f = this.fogSent;
    if (!w || !f) return;
    const bits = f.mask.bits.slice(); // the worker gets its own copy, moved rather than copied again
    w.postMessage({ type: "fog", body: f.body, n: f.mask.n, bits }, [bits.buffer]);
  }

  private send(ch: Channel, want: Wanted) {
    const w = this.ensure();
    if (!w) return want.done?.(null);
    const id = ++this.seq;
    ch.inFlight = { ...want, id };
    this.byId.set(id, ch);
    const req = want.req;
    w.postMessage({ type: "render", id, body: want.body, c: req.c, rot: req.rot, ppr: req.ppr, w: Math.max(1, Math.round(req.w)), h: Math.max(1, Math.round(req.h)), limb: !!req.limb });
  }

  private ensure(): AtlasWorker | null {
    if (this.worker || this.down) return this.worker;
    const w = this.spawn();
    if (!w) return null;
    this.worker = w;
    w.onmessage = (e) => {
      if (this.worker === w) this.receive(e.data);
    };
    w.onerror = (e) => this.failed(w, e?.message ?? "error");
    w.onmessageerror = () => this.failed(w, "unreadable message");
    return w;
  }

  /** The worker broke: let every waiting view go, then replace it (a few times) with the bake and the fog sent again. */
  private failed(w: AtlasWorker, why: string) {
    if (this.worker !== w) return;
    console.error("[map] atlas worker failed:", why);
    w.onmessage = w.onerror = w.onmessageerror = null;
    try {
      w.terminate();
    } catch {
      // already gone
    }
    this.worker = null;
    this.down = true;
    this.baked = 0;
    const waiting: Wanted[] = [];
    for (const ch of this.channels.values()) {
      if (ch.inFlight) waiting.push(ch.inFlight);
      if (ch.wanted) waiting.push(ch.wanted);
      ch.inFlight = ch.wanted = null;
    }
    this.byId.clear();
    for (const want of waiting) want.done?.(null);
    if (this.restarts >= MAX_RESTARTS) {
      console.error("[map] atlas worker gave up after", MAX_RESTARTS, "restarts: the map stays blank this visit");
      return;
    }
    this.later(() => {
      this.down = false;
      const next = this.ensure();
      if (!next) return;
      if (this.body) next.postMessage({ type: "bake", body: this.body, near: this.near });
      this.postFog(next);
    }, RESTART_MS * 2 ** this.restarts++);
  }

  private receive(m: MapWorkerOut) {
    if (m.type === "bakeFailed") {
      if (this.worker) this.failed(this.worker, `bake of ${m.body}: ${m.error}`);
      return;
    }
    if (m.type === "face") {
      if (m.body !== this.body) return;
      this.baked = m.baked;
      this.bakeMs += m.ms;
      if (m.baked === 6) this.restarts = 0; // a whole bake came through: the worker is sound
      for (const l of this.faceListeners) l(m.body, m.baked);
      return;
    }
    const ch = this.byId.get(m.id);
    this.byId.delete(m.id);
    if (!ch || ch.inFlight?.id !== m.id) return closeImage(m.bitmap);
    const { req, body, done } = ch.inFlight;
    ch.inFlight = null;
    if (m.error) console.warn("[map] view not drawn:", m.error);
    if (!done) closeImage(m.bitmap);
    else {
      let image: CanvasImageSource | null = m.bitmap;
      if (!image && m.pixels) {
        const c = document.createElement("canvas");
        c.width = m.w;
        c.height = m.h;
        c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(m.pixels), m.w, m.h), 0, 0);
        image = c;
      }
      done(image ? { image, req, body, baked: m.baked } : null);
    }
    const next = ch.wanted;
    ch.wanted = null;
    if (next && !ch.inFlight) this.send(ch, next);
  }
}

/** One atlas worker for the session (re-bakes on travel). */
export const mapAtlas = new MapAtlasClient();
