// Web Worker: bakes a body's map atlas (ui/mapRaster.ts) once, the face under the player first, and
// draws map views from it on request (the map's globe, the minimap's tile), so the main thread only
// draws finished images. Requests are served between faces while baking. The last few bodies' atlases
// are kept, so going back to a planet doesn't bake it again; the fog mask (ui/mapFog.ts) arrives from
// the main thread whenever the player sees new ground.

import { BODIES, createTerrain, FACES, type BodyId, type Face } from "@firstlight/shared";
import { fogField, type FogField } from "../ui/mapFog.ts";
import { atlasResolution, bakeFace, renderView, siteRaster, type Atlas, type TownRaster } from "../ui/mapRaster.ts";
import { mapView } from "../ui/mapView.ts";
import type { V3 } from "../social/compassMath.ts";

export type MapWorkerIn =
  | { type: "bake"; body: BodyId; near: V3 }
  | { type: "fog"; body: BodyId; n: number; bits: Uint8Array }
  | { type: "render"; id: number; body: BodyId; c: V3; rot: number; ppr: number; w: number; h: number; limb: boolean };

export type MapWorkerOut =
  | { type: "face"; body: BodyId; baked: number; ms: number }
  | { type: "rendered"; id: number; body: BodyId; baked: number; w: number; h: number; bitmap: ImageBitmap | null; pixels: ArrayBuffer | null };

const scope = self as unknown as { postMessage(m: MapWorkerOut, transfer?: Transferable[]): void; onmessage: ((e: MessageEvent<MapWorkerIn>) => void) | null };

interface Baked {
  atlas: Atlas;
  town: TownRaster | null;
  baked: number;
}

/** Bodies whose atlases stay in memory (≤ 9.4 MB each); the least recently visited goes first. */
const KEEP = 3;
const cache = new Map<BodyId, Baked>();
const fogs = new Map<BodyId, FogField>();
let gen = 0;
let current: Baked | null = null;
const queue: Extract<MapWorkerIn, { type: "render" }>[] = [];
let draining = false;

async function bake(body: BodyId, near: V3, g: number) {
  const kept = cache.get(body);
  if (kept) {
    // Back on a body baked earlier: move it to the newest end and carry on where its bake stopped.
    cache.delete(body);
    cache.set(body, kept);
    current = kept;
    scope.postMessage({ type: "face", body, baked: kept.baked, ms: 0 });
    if (kept.baked === 6) return;
  }
  const terrain = createTerrain(body);
  const n = atlasResolution(terrain.body.radius);
  const entry: Baked = kept ?? { atlas: { body, n, faces: [null, null, null, null, null, null], heights: [null, null, null, null, null, null] }, town: siteRaster(body), baked: 0 };
  cache.set(body, entry);
  while (cache.size > KEEP) cache.delete(cache.keys().next().value!);
  current = entry;
  // Nearest face first: the minimap has its ground within a fraction of the bake.
  const order = ([0, 1, 2, 3, 4, 5] as Face[]).sort((a, b) => {
    const na = FACES[a]!.n, nb = FACES[b]!.n;
    return nb[0] * near[0] + nb[1] * near[1] + nb[2] * near[2] - (na[0] * near[0] + na[1] * near[1] + na[2] * near[2]);
  });
  for (const face of order) {
    if (entry.atlas.faces[face]) continue;
    await new Promise((r) => setTimeout(r, 0)); // let render requests and a new body in
    if (g !== gen) return;
    const t0 = performance.now();
    const f = bakeFace(terrain, face, n);
    entry.atlas.faces[face] = f.colour;
    entry.atlas.heights[face] = f.height;
    entry.baked++;
    scope.postMessage({ type: "face", body, baked: entry.baked, ms: performance.now() - t0 });
    void drain();
  }
}

async function drain() {
  if (draining) return;
  draining = true;
  try {
    while (queue.length) {
      const r = queue.shift()!;
      const cur = current;
      if (!cur || cur.atlas.body !== r.body) {
        // Not this body's atlas (yet): answer anyway, so the client never waits on it.
        scope.postMessage({ type: "rendered", id: r.id, body: r.body, baked: 0, w: r.w, h: r.h, bitmap: null, pixels: null });
        continue;
      }
      const out = new Uint32Array(r.w * r.h);
      renderView(cur.atlas, mapView(r.c, r.rot, r.ppr, r.w, r.h), out, { radius: BODIES[r.body].radius, town: cur.town, limb: r.limb, fog: fogs.get(r.body) ?? null });
      const pixels = new Uint8ClampedArray(out.buffer);
      let bitmap: ImageBitmap | null = null;
      if (typeof createImageBitmap === "function" && typeof ImageData === "function") {
        try {
          bitmap = await createImageBitmap(new ImageData(pixels, r.w, r.h));
        } catch {
          bitmap = null;
        }
      }
      const msg: MapWorkerOut = { type: "rendered", id: r.id, body: r.body, baked: cur.baked, w: r.w, h: r.h, bitmap, pixels: bitmap ? null : out.buffer };
      scope.postMessage(msg, bitmap ? [bitmap] : [out.buffer]);
    }
  } finally {
    draining = false;
  }
}

scope.onmessage = (e) => {
  const m = e.data;
  if (m.type === "bake") {
    if (current?.atlas.body === m.body) return;
    gen++;
    void bake(m.body, m.near, gen);
  } else if (m.type === "fog") {
    fogs.set(m.body, fogField({ n: m.n, bits: m.bits }));
  } else {
    queue.push(m); // the client keeps one request in flight per view, so this stays short
    void drain();
  }
};
