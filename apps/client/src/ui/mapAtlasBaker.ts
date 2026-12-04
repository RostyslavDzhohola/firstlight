// The map atlas worker's logic, apart from the worker scope so it runs in node tests
// (world/mapAtlas.worker.ts is the thin shell). It bakes a body's atlas (mapRaster.ts) once, the face
// under the player first, and draws map views from it on request (the map's globe, the minimap's
// tile). Requests are served between faces while baking. The last few bodies' atlases are kept, so
// going back to a planet doesn't bake it again; the fog mask (mapFog.ts) arrives from the main thread
// whenever the player sees new ground. Every render request gets exactly one reply, also when it
// fails, so the client's view channels can never wait on a lost one.

import { BODIES, createTerrain, FACES, type BodyId, type Face, type Terrain } from "@firstlight/shared";
import { fogField, fogResolution, newFogMask, type FogField } from "./mapFog.ts";
import { atlasResolution, bakeFace, renderView, siteRaster, type Atlas, type FaceBake, type TownRaster } from "./mapRaster.ts";
import { mapView } from "./mapView.ts";
import type { V3 } from "../social/compassMath.ts";

export type MapWorkerIn =
  | { type: "bake"; body: BodyId; near: V3 }
  | { type: "fog"; body: BodyId; n: number; bits: Uint8Array }
  /** Another player's fog must never show: forget every mask (the main thread sends the new one). */
  | { type: "clearFog" }
  | { type: "render"; id: number; body: BodyId; c: V3; rot: number; ppr: number; w: number; h: number; limb: boolean };

export type MapWorkerOut =
  | { type: "face"; body: BodyId; baked: number; ms: number }
  /** A bake that threw: the client restarts the worker (a few times). */
  | { type: "bakeFailed"; body: BodyId; error: string }
  /** `bitmap` and `pixels` both null: not drawn (another body's atlas, or `error`). `baked` is the face count the image was drawn from. */
  | { type: "rendered"; id: number; body: BodyId; baked: number; w: number; h: number; bitmap: ImageBitmap | null; pixels: ArrayBuffer | null; error?: string };

type RenderRequest = Extract<MapWorkerIn, { type: "render" }>;

interface Baked {
  atlas: Atlas;
  town: TownRaster | null;
  baked: number;
}

/** Bodies whose atlases stay in memory (≤ 9.4 MB each); the least recently visited goes first. */
export const KEEP_ATLASES = 3;

export interface BakerDeps {
  post(m: MapWorkerOut, transfer?: Transferable[]): void;
  /** Turn drawn pixels into a bitmap, or null where the scope can't (the pixels are sent instead). */
  toBitmap?(pixels: Uint8ClampedArray<ArrayBuffer>, w: number, h: number): Promise<ImageBitmap | null>;
  /** Let queued messages in between faces. */
  pause?(): Promise<void>;
  now?(): number;
  /** Test seams: the real bake takes about a second a face. */
  resolution?(radius: number): number;
  bakeFace?(terrain: Terrain, face: Face, n: number): FaceBake;
  site?(body: BodyId): TownRaster | null;
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export class AtlasBaker {
  private readonly cache = new Map<BodyId, Baked>();
  private readonly fogs = new Map<BodyId, FogField>();
  private readonly veiled = new Map<number, FogField>();
  private readonly queue: RenderRequest[] = [];
  private gen = 0;
  private current: Baked | null = null;
  private draining = false;

  constructor(private readonly deps: BakerDeps) {}

  handle(m: MapWorkerIn) {
    if (m.type === "bake") {
      const cur = this.current;
      if (cur?.atlas.body === m.body) {
        // Asked again for the body in hand (the client restarted, or missed the faces): say where the bake stands.
        this.deps.post({ type: "face", body: m.body, baked: cur.baked, ms: 0 });
        return;
      }
      const g = ++this.gen;
      void this.bake(m.body, m.near, g).catch((e: unknown) => {
        if (g === this.gen) this.current = null; // a later bake of this body starts over where this one stopped
        this.deps.post({ type: "bakeFailed", body: m.body, error: message(e) });
      });
    } else if (m.type === "fog") {
      this.fogs.set(m.body, fogField({ n: m.n, bits: m.bits }));
    } else if (m.type === "clearFog") {
      this.fogs.clear();
    } else {
      this.queue.push(m); // the client keeps one request in flight per view, so this stays short
      void this.drain();
    }
  }

  private async bake(body: BodyId, near: V3, g: number) {
    const { post } = this.deps;
    const kept = this.cache.get(body);
    if (kept) {
      // Back on a body baked earlier: move it to the newest end and carry on where its bake stopped.
      this.cache.delete(body);
      this.cache.set(body, kept);
      this.current = kept;
      post({ type: "face", body, baked: kept.baked, ms: 0 });
      if (kept.baked === 6) return;
    }
    const terrain = createTerrain(body);
    const n = (this.deps.resolution ?? atlasResolution)(terrain.body.radius);
    const entry: Baked = kept ?? { atlas: { body, n, faces: [null, null, null, null, null, null], heights: [null, null, null, null, null, null] }, town: (this.deps.site ?? siteRaster)(body), baked: 0 };
    this.cache.set(body, entry);
    while (this.cache.size > KEEP_ATLASES) this.cache.delete(this.cache.keys().next().value!);
    this.current = entry;
    // Nearest face first: the minimap has its ground within a fraction of the bake.
    const order = ([0, 1, 2, 3, 4, 5] as Face[]).sort((a, b) => {
      const na = FACES[a]!.n, nb = FACES[b]!.n;
      return nb[0] * near[0] + nb[1] * near[1] + nb[2] * near[2] - (na[0] * near[0] + na[1] * near[1] + na[2] * near[2]);
    });
    const now = this.deps.now ?? (() => performance.now());
    const pause = this.deps.pause ?? (() => new Promise<void>((r) => setTimeout(r, 0)));
    for (const face of order) {
      if (entry.atlas.faces[face]) continue;
      await pause(); // let render requests and a new body in
      if (g !== this.gen) return;
      const t0 = now();
      const f = (this.deps.bakeFace ?? bakeFace)(terrain, face, n);
      entry.atlas.faces[face] = f.colour;
      entry.atlas.heights[face] = f.height;
      entry.baked++;
      post({ type: "face", body, baked: entry.baked, ms: now() - t0 });
      void this.drain();
    }
  }

  /** The fog to draw `body` with: its mask, everything veiled until the mask arrives, or none where the body has no fog. */
  private fogFor(body: BodyId): FogField | null {
    const known = this.fogs.get(body);
    if (known) return known;
    const n = fogResolution(body);
    if (!n) return null;
    let blank = this.veiled.get(n);
    if (!blank) this.veiled.set(n, (blank = fogField(newFogMask(n))));
    return blank;
  }

  private async drain() {
    if (this.draining) return;
    this.draining = true;
    const { post } = this.deps;
    try {
      while (this.queue.length) {
        const r = this.queue.shift()!;
        const none = (baked: number, error?: string) => post({ type: "rendered", id: r.id, body: r.body, baked, w: r.w, h: r.h, bitmap: null, pixels: null, ...(error ? { error } : {}) });
        const cur = this.current;
        if (!cur || cur.atlas.body !== r.body) {
          none(0); // not this body's atlas (yet): answer anyway, so the client never waits on it
          continue;
        }
        // The face count goes with the pixels: the bake carries on while the bitmap is made, and
        // an image drawn from five faces must not be reported as complete.
        const baked = cur.baked;
        try {
          const out = new Uint32Array(r.w * r.h);
          renderView(cur.atlas, mapView(r.c, r.rot, r.ppr, r.w, r.h), out, { radius: BODIES[r.body].radius, town: cur.town, limb: r.limb, fog: this.fogFor(r.body) });
          const pixels = new Uint8ClampedArray(out.buffer);
          let bitmap: ImageBitmap | null = null;
          try {
            bitmap = (await this.deps.toBitmap?.(pixels, r.w, r.h)) ?? null;
          } catch {
            bitmap = null;
          }
          post({ type: "rendered", id: r.id, body: r.body, baked, w: r.w, h: r.h, bitmap, pixels: bitmap ? null : out.buffer }, bitmap ? [bitmap] : [out.buffer]);
        } catch (e) {
          none(baked, message(e));
        }
      }
    } finally {
      this.draining = false;
    }
  }
}
